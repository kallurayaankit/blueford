require "base64"

class Provider
  def initialize(config, remote_id, transport: Transport)
    @config, @kind, @remote, @transport = config, config.fetch("kind"), remote_id.to_s, transport
    raise ArgumentError unless @remote.match?(/\A[1-9]\d{0,18}\z/)
    @project = config.fetch("project")
    token = ENV.fetch(config.fetch("token_env"))
    case @kind
    when "github"
      @url = "https://api.github.com/repos/#{@project}/issues/#{@remote}"
      @headers = { "Authorization" => "Bearer #{token}" }
    when "gitlab"
      @url = "https://gitlab.com/api/v4/projects/#{ERB::Util.url_encode(@project)}/issues/#{@remote}"
      @headers = { "PRIVATE-TOKEN" => token }
    when "jira"
      @url = "https://#{config.fetch("site")}/rest/api/3/issue/#{@remote}"
      auth = Base64.strict_encode64("#{ENV.fetch(config.fetch("email_env"))}:#{token}")
      @headers = { "Authorization" => "Basic #{auth}" }
    else raise ArgumentError
    end
  end

  def read
    data = JSON.parse(@transport.request(:get, @url, @headers))
    if @kind == "jira"
      fields = data.fetch("fields")
      raise Work::Invalid, "Wrong Jira project" unless fields.dig("project", "key") == @project
      result = { "title" => fields.fetch("summary") }
      { "status" => "statuses", "priority" => "priorities", "kind" => "types" }.each do |local, name|
        next unless @config.key?(name)
        remote_field = local == "kind" ? "issuetype" : local
        remote_value = fields.dig(remote_field, "id").to_s
        result[local] = @config[name].key(remote_value) || raise(Work::Invalid, "Unknown #{name} mapping")
      end
      result
    else
      raise Work::Invalid, "Pull requests cannot be updated as issues" if data["pull_request"]
      result = { "title" => data.fetch("title"), "closed" => data.fetch("state") == "closed" }
      result["description"] = data[@kind == "github" ? "body" : "description"].to_s if @config["sync_description"]
      result
    end
  end

  def push(values)
    if @kind == "jira"
      fields = {}
      fields["summary"] = values["title"] if values.key?("title")
      fields["priority"] = { id: @config.fetch("priorities").fetch(values["priority"]) } if values.key?("priority")
      fields["issuetype"] = { id: @config.fetch("types").fetch(values["kind"]) } if values.key?("kind")
      @transport.request(:put, @url, @headers, {fields: fields}.to_json) unless fields.empty?
      if values.key?("status")
        url = "#{@url}/transitions"
        target = @config.fetch("statuses").fetch(values["status"])
        choices = JSON.parse(@transport.request(:get, url, @headers)).fetch("transitions")
        transition = choices.find { |row| row.dig("to","id").to_s == target }
        raise Work::Invalid, "Jira transition unavailable" unless transition
        @transport.request(:post, url, @headers, {transition: {id: transition.fetch("id")}}.to_json)
      end
    else
      body = values.slice("title")
      body[@kind == "github" ? "body" : "description"] = values["description"] if values.key?("description")
      if values.key?("closed")
        if @kind == "github"
          body["state"] = values["closed"] ? "closed" : "open"
        else
          body["state_event"] = values["closed"] ? "close" : "reopen"
        end
      end
      @transport.request(@kind == "github" ? :patch : :put, @url, @headers, body.to_json)
    end
  end
end
