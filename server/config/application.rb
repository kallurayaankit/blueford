require_relative "boot"
require "rails"
require "active_model/railtie"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"
require "rails/test_unit/railtie"

Bundler.require(*Rails.groups)
module Blueford
  class Application < Rails::Application
    config.load_defaults 8.1
    config.eager_load = !Rails.env.development?
    config.enable_reloading = Rails.env.development?
    config.secret_key_base = ENV.fetch("SECRET_KEY_BASE") if Rails.env.production?
    if Rails.env.test?
      require "uri"
      abort "Tests require a dedicated *_test database" unless URI.parse(ENV.fetch("DATABASE_URL")).path.end_with?("_test")
      ENV["BLUEFORD_EXTENSIONS"] = "{}"
    end
    config.session_store :cookie_store, key: "_blueford_server", same_site: :lax, httponly: true, expire_after: 43_200
    config.force_ssl = Rails.env.production? && ENV["BLUEFORD_TLS"] == "1"
    config.public_file_server.enabled = true
    config.ssl_options = { redirect: { exclude: ->(req) { %w[/up /ready].include?(req.path) } } }
    config.hosts << ENV.fetch("BLUEFORD_HOST") if Rails.env.production? && ENV["BLUEFORD_HOST"].present?
    config.hosts << "127.0.0.1" if Rails.env.production? && ENV["BLUEFORD_HOST"].present?
    config.action_controller.allow_forgery_protection = true
    config.active_record.schema_format = :ruby
    config.active_record.dump_schema_after_migration = false
    config.filter_parameters += [:password, :token, :secret, :payload, :authorization, :comment, :body, :description]
    config.logger = ActiveSupport::Logger.new($stdout)
    config.log_level = :warn
    config.content_security_policy do |policy|
      policy.default_src :self
      policy.object_src :none
      policy.frame_ancestors :none
      policy.base_uri :self
      policy.form_action :self
    end
  end
end
