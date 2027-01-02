require "json"
require "uri"

class Extensions
  API = 1
  TOPICS = %w[issue.created.v1 issue.updated.v1 comment.created.v1].freeze
  KINDS = %w[webhook github gitlab jira bridge].freeze

  def self.all
    JSON.parse(ENV.fetch("BLUEFORD_EXTENSIONS", "{}")).each do |name, config|
      raise "Invalid extension ID" unless name.match?(/\A[a-z0-9_-]{1,48}\z/)
      %w[disabled read_only sync_description].each do |flag|
        raise "Expected a boolean for #{flag}" if config.key?(flag) && ![true, false].include?(config[flag])
      end
      next if config["disabled"] == true
      raise "Incompatible extension #{name}" unless config["api"] == API && KINDS.include?(config["kind"])
      raise "Invalid project" unless config["project_id"].is_a?(Integer)
      raise "Unrecognized event" unless config.fetch("topics", TOPICS).is_a?(Array) && (config.fetch("topics", TOPICS) - TOPICS).empty?
      raise "Missing secret for #{name}" unless ENV.fetch(config.fetch("secret_env")).bytesize >= 32
      if config["kind"] == "bridge"
        raise "Invalid actor" unless config["actor_id"].is_a?(Integer)
        raise "Unknown bridge operation" unless config["operations"].is_a?(Array) &&
          (config["operations"] - %w[comment status]).empty?
      elsif config["kind"] == "webhook"
        address = URI.parse(config.fetch("url"))
        raise "HTTPS required" unless address.is_a?(URI::HTTPS) && address.host && !address.userinfo && !address.fragment
      else
        raise "Missing API token for #{name}" if ENV.fetch(config.fetch("token_env")).blank?
        raise "Invalid actor" unless config["actor_id"].is_a?(Integer)
        case config["kind"]
        when "jira"
          raise "Invalid Jira site" unless config.fetch("site").match?(/\A[a-z0-9-]+\.atlassian\.net\z/)
          raise "Invalid project" unless config.fetch("project").match?(/\A[A-Z][A-Z0-9_]*\z/)
          ENV.fetch(config.fetch("email_env"))
          {"statuses" => Issue::STATES, "priorities" => Issue::PRIORITIES, "types" => Issue::KINDS}.each do |field, valid|
            next unless config.key?(field)
            map = config[field]
            raise "Invalid mapping for #{field}" unless map.is_a?(Hash) && map.any? &&
              (map.keys - valid).empty? && map.values.uniq.size == map.size &&
              map.values.all? { |id| id.is_a?(String) && id.match?(/\A[0-9]+\z/) }
          end
        else
          raise "Invalid repository" unless config.fetch("project").match?(/\A[\w.-]+(?:\/[\w.-]+)+\z/) &&
            config["project"].split("/").none? { |part| %w[. ..].include?(part) }
        end
      end
    end
  end

  def self.targets(event)
    all.filter_map do |name, config|
      next if config["disabled"] || config["project_id"] != event.issue.project_id || name == event.origin
      next if config["kind"] == "bridge"
      next unless config.fetch("topics", TOPICS).include?(event.topic)
      next unless config["kind"] == "webhook" || (event.topic == "issue.updated.v1" && event.issue.external_links.exists?(source: name))
      name
    end
  end
end
