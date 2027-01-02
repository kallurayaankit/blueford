require "openssl"

class HooksController < ActionController::API
  # Connectors use notifications as hints. Never trust inbound fields as updates.
  def create
    source = params[:source].to_s
    config = Extensions.all[source]
    return head :not_found unless config && !config["disabled"] && config["kind"] != "webhook"
    return head :payload_too_large if request.raw_post.bytesize > 1.megabyte
    secret = ENV.fetch(config.fetch("secret_env"))
    github = config["kind"] == "github"
    if github
      actual = request.headers["X-Hub-Signature-256"].to_s
      expected = "sha256=" + OpenSSL::HMAC.hexdigest("SHA256", secret, request.raw_post)
      delivery = request.headers["X-GitHub-Delivery"].to_s
    else
      time = request.headers["X-Blueford-Time"].to_s
      return head :unauthorized if (Time.now.to_i - time.to_i).abs > 300
      delivery = request.headers["X-Blueford-Id"].to_s
      actual = request.headers["X-Blueford-Signature"].to_s
      expected = OpenSSL::HMAC.hexdigest("SHA256", secret, "#{time}.#{delivery}.#{request.raw_post}")
    end
    return head :unauthorized unless ActiveSupport::SecurityUtils.secure_compare(actual, expected)
    return head :bad_request unless delivery.length.between?(1,128)
    body = JSON.parse(request.raw_post)
    return head :bad_request unless body.is_a?(Hash)
    if github
      return head :accepted if request.headers["X-GitHub-Event"] == "ping"
      return head :forbidden unless body.dig("repository", "full_name") == config["project"]
      remote_id = body.dig("issue", "number").to_s
    else
      remote_id = body["remote_id"].to_s
    end
    if config["kind"] == "bridge"
      return head :forbidden unless config.fetch("operations").include?(body["operation"])
      return head :bad_request unless body["issue_id"].is_a?(Integer)
      return head :not_found unless Issue.exists?(project_id: config.fetch("project_id"), id: body["issue_id"])
      payload = body.slice("issue_id", "operation", "body", "status", "version")
    else
      return head :accepted unless ExternalLink.exists?(source: source, remote_id: remote_id)
      payload = { remote_id: remote_id }
    end
    Receipt.create_or_find_by!(source: source, external_id: "hook:#{delivery}") do |row|
      row.payload = payload
      row.available_at = Time.current
    end
    head :accepted
  rescue JSON::ParserError, TypeError
    head :bad_request
  end
end
