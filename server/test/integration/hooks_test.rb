require "test_helper"
require "minitest/mock"
require "openssl"

class HooksTest < ActionDispatch::IntegrationTest
  test "a signed CI bridge posts one comment, rejects anonymous and out of scope events" do
    issue = task("integration")
    cfg = { "kind" => "bridge", "project_id" => @project.id, "operations" => ["comment"],
      "actor_id" => @admin.id, "secret_env" => "RAILS_ENV" }
    data = { issue_id: issue.id, operation: "comment", body: "Build 15 passed" }.to_json
    time = Time.now.to_i.to_s
    signature = OpenSSL::HMAC.hexdigest("SHA256", ENV.fetch("RAILS_ENV"), "#{time}.build15.#{data}")
    headers = {"Content-Type"=>"application/json", "X-Blueford-Id"=>"build15", "X-Blueford-Time"=>time,
      "X-Blueford-Signature"=>signature}
    Extensions.stub(:all, {"ci"=>cfg}) do
      post "/hooks/ci", params: data, headers: headers.except("X-Blueford-Signature")
      assert_response :unauthorized
      2.times do
        post "/hooks/ci", params: data, headers: headers
        assert_response :accepted
      end
      Dispatcher.tick
      assert_equal ["Build 15 passed"], issue.comments.pluck(:body)
      post "/hooks/ci", params: data, headers: headers
      Dispatcher.tick
      assert_equal 1, issue.comments.count
      cfg["project_id"] = -1
      post "/hooks/ci", params: data, headers: headers
      assert_response :not_found
    end
  end

  test "GitHub signatures are mandatory and replayed deliveries deduplicate" do
    issue = task("linked")
    issue.external_links.create!(source: "demo", remote_id: "7")
    config = {"kind" => "github", "project" => "org/demo", "secret_env" => "RAILS_ENV"}
    data = {repository: {full_name: "org/demo"}, issue: {number: 7}}.to_json
    headers = { "Content-Type" => "application/json", "X-GitHub-Delivery" => "sample" }
    Extensions.stub(:all, {"demo"=>config}) do
      post "/hooks/demo", params: data, headers: headers
      assert_response :unauthorized
      headers["X-Hub-Signature-256"] = "sha256=" + OpenSSL::HMAC.hexdigest("SHA256", ENV.fetch("RAILS_ENV"), data)
      assert_difference("Receipt.count", 1) do
        2.times do
          post "/hooks/demo", params: data, headers: headers
          assert_response :accepted
        end
      end
    end
  end
end
