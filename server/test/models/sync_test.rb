require "test_helper"
require "minitest/mock"

class SyncTest < ActiveSupport::TestCase
  test "manifest validation and disabled incompatible plugins" do
    initial = ENV["BLUEFORD_EXTENSIONS"]
    ENV["BLUEFORD_EXTENSIONS"] = { unsupported: { api: 2, kind: "webhook", project_id: 1 } }.to_json
    assert_raises(RuntimeError) { Extensions.all }
    ENV["BLUEFORD_EXTENSIONS"] = { unsupported: { api: 2, disabled: true } }.to_json
    assert task("Allowed").persisted?
  ensure
    ENV["BLUEFORD_EXTENSIONS"] = initial
  end

  test "issue providers map close and reopen, descriptions are opt-in" do
    calls = []
    transport = Object.new
    transport.define_singleton_method(:request) do |method, url, _headers, body = nil|
      calls << [method, url, body && JSON.parse(body)]
      {title: "Test", state: "open", body: "Private"}.to_json
    end
    %w[github gitlab].each do |kind|
      provider = Provider.new({"project"=>"org/demo", "kind"=>kind, "token_env"=>"RAILS_ENV"}, "12", transport: transport)
      assert_equal({"title"=>"Test", "closed"=>false}, provider.read)
      provider.push("closed"=>true)
      assert_equal(kind == "github" ? {"state"=>"closed"} : {"state_event"=>"close"}, calls.last.last)
      provider.push("closed"=>false)
      assert_equal(kind == "github" ? {"state"=>"open"} : {"state_event"=>"reopen"}, calls.last.last)
    end
  end

  class Fake
    attr_reader :remote, :calls
    def initialize(fields)
      @remote, @calls = fields, []
    end
    def read = @remote.dup
    def push(values)
      @calls << values
      @remote.merge!(values)
    end
  end

  test "conflicts require a reviewed pair, independent changes merge, retries converge" do
    issue = task("local")
    link = issue.external_links.create!(source: "origin", remote_id: "1")
    remote = Fake.new("title" => "external", "closed" => false)
    service = Synchronize.new({ "project_id" => @project.id, "actor_id" => @admin.id }, link, remote: remote)
    service.call
    assert_equal ["title"], link.conflicts.keys
    reviewed = link.conflicts
    remote.remote["title"] = "newer"
    service.call("expected" => reviewed, "resolution" => "local")
    assert_empty remote.calls
    service.call("expected" => link.conflicts, "resolution" => "remote")
    assert_equal "newer", issue.reload.title
    issue.update!(title: "revised")
    remote.remote["closed"] = true
    2.times { service.call }
    assert_equal "Done", issue.reload.status
    assert_equal [{ "title" => "revised" }], remote.calls
    assert_empty link.conflicts
  end

  test "transactional delivery, rollback and retry exhaustion" do
    config = { "kind" => "webhook", "project_id" => @project.id }
    Extensions.stub(:all, {"demo" => config}) do
      assert_no_difference("Delivery.count") do
        Workspace.transaction { task("gone"); raise ActiveRecord::Rollback }
      end
      task("stays")
      job = Delivery.last
      Transport.stub(:deliver, ->(*) { raise Transport::Failure.new(429, 60) }) do
        Dispatcher.tick
        assert_equal "pending", job.reload.state
        assert_operator job.available_at, :>, 55.seconds.from_now
        5.times do
          job.update!(available_at: Time.current)
          Dispatcher.tick
          job.reload
        end
        assert_equal "dead", job.state
        assert_equal "HTTP 429", job.last_error
      end
    end
  end

  test "Jira status uses the allowed transition and maps priorities by id" do
    config = { "kind" => "jira", "site" => "example.atlassian.net", "project" => "STU",
      "email_env" => "RAILS_ENV", "token_env" => "RAILS_ENV", "statuses" => {"Done"=>"20"},
      "priorities" => {"High"=>"1"} }
    calls = []
    transport = Object.new
    transport.define_singleton_method(:request) do |method, url, _headers, body = nil|
      calls << [method, url, body && JSON.parse(body)]
      {transitions: [{id: "31", to: {id: "20"}}]}.to_json
    end
    Provider.new(config, "12", transport: transport).push("status"=>"Done", "priority"=>"High")
    assert_equal "1", calls.first.last.dig("fields","priority","id")
    assert_equal "31", calls.last.last.dig("transition","id")
    assert_equal :post, calls.last.first
  end
end
