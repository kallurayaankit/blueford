require "test_helper"

class ImportTest < ActiveSupport::TestCase
  test "imports once, preserves history and rolls back invalid links" do
    time = "2026-01-01T12:00:00.000Z"
    data = { version: 1, projects: [{ id: "p", key: "LAB", name: "Lab" }],
      milestones: [{ id: "m", name: "M1", projectId: "p", due: "2027-02-01" }],
      issues: [{ id: "i", number: 42, projectId: "p", milestoneId: "m", title: "Plan", status: "Done",
        type: "Task", priority: "High", assignee: "Tester", description: "Test", createdAt: time, updatedAt: time,
        activity: [{ at: time, text: "Imported history" }], comments: [{ at: time, text: "Ready" }] }] }
    loader = ImportLocal.new(@admin)
    assert_raises(Work::Invalid) { loader.call(data.to_json.sub('"milestoneId":"m"', '"milestoneId":"bad"')) }
    assert_equal 1, @space.projects.count
    loader.call(data.to_json)
    issue = @space.issues.first
    assert_equal "LAB-42", issue.legacy_key
    assert_equal "Ready", issue.comments.first.body
    assert_equal "M1", issue.milestone.name
    assert_raises(ActiveRecord::RecordNotUnique) { loader.call(data.to_json) }
    assert_equal 1, @space.issues.count
  end
end
