require "test_helper"
require "minitest/mock"
require "openssl"

class HooksTest < ActionDispatch::IntegrationTest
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
