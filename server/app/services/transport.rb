require "net/http"
require "openssl"

class Transport
  class Failure < StandardError
    attr_reader :status, :delay
    def initialize(status, delay = nil)
      @status, @delay = status, delay
      super("HTTP #{status}")
    end
  end

  def self.request(method, url, headers, body = nil)
    uri = URI.parse(url)
    raise ArgumentError, "HTTPS required" unless uri.is_a?(URI::HTTPS)
    req = Net::HTTP.const_get(method.to_s.capitalize).new(uri, { "Content-Type" => "application/json",
      "Accept" => "application/json", "User-Agent" => "Blueford-Server/2" }.merge(headers))
    req.body = body if body
    res = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 4, read_timeout: 12, write_timeout: 8,
      max_retries: 0) { |http| http.request(req) }
    unless res.is_a?(Net::HTTPSuccess)
      delay = res["Retry-After"]
      delay = Time.httpdate(delay).to_i - Time.now.to_i if delay && !delay.match?(/\A\d+\z/)
      raise Failure.new(res.code.to_i, delay.to_i)
    end
    res.body
  end

  def self.deliver(config, event)
    body = event.envelope.to_json
    time = Time.now.to_i.to_s
    signature = OpenSSL::HMAC.hexdigest("SHA256", ENV.fetch(config.fetch("secret_env")), "#{time}.#{event.id}.#{body}")
    request(:post, config.fetch("url"), { "X-Blueford-Time" => time, "X-Blueford-Id" => event.id.to_s,
      "X-Blueford-Signature" => signature }, body)
  end
end
