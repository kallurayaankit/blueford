require "test_helper"

class WorkTest < ActiveSupport::TestCase
  test "cycle and stale checks roll back every change" do
    a = task("first")
    b = task("second", parent_id: a.id)
    assert_raises(ActiveRecord::RecordInvalid) do
      @work.write(project_id: @project.id, id: a.id, version: 0, fields: { parent_id: b.id })
    end
    @work.write(project_id: @project.id, id: a.id, version: 0, fields: {}, blockers: [b.id])
    assert_raises(ActiveRecord::RecordInvalid) do
      @work.write(project_id: @project.id, id: b.id, version: 0, fields: {}, blockers: [a.id])
    end
    assert_raises(Work::Stale) { @work.write(project_id: @project.id, id: a.id, version: 0, fields: { title: "lost update" }) }
    assert_equal 3, @space.events.count
    assert_equal "first", a.reload.title
  end

  test "workspace scoping and permissions" do
    foreign = Workspace.create!(name: "Other").projects.create!(name: "Other", code: "OTH")
    assert_raises(ActiveRecord::RecordNotFound) { @work.write(project_id: foreign.id, fields: {title: "invalid"}) }
    @admin.update!(role: "viewer")
    assert_raises(Work::Invalid) { task("invalid") }
  end

  test "same title in two projects moves independently under a shared release" do
    other = @space.projects.create!(name: "Website", code: "WEB")
    release = @space.plans.create!(name: "Launch", kind: "release")
    first = task("Final review", release_id: release.id)
    second = @work.write(project_id: other.id, fields: { title: first.title, release_id: release.id }, blockers: [first.id])
    assert second.blocked?
    @work.write(project_id: @project.id, id: first.id, version: 0, fields: { status: "Done" })
    assert_equal "Backlog", second.reload.status
    refute second.blocked?
    assert_equal 1, release.leaves.where(status: "Done").count
    assert_raises(ActiveRecord::RecordNotFound) do
      @work.write(project_id: @project.id, id: second.id, version: 0, fields: {status: "Done"})
    end
  end

  test "limits and cross-project planning" do
    release = @space.plans.create!(name: "Release", kind: "release")
    root = task("parent", release_id: release.id)
    child = task("child", release_id: release.id, parent_id: root.id)
    assert_equal [child], release.leaves.to_a
    @project.update!(limits: { "Backlog" => 2 })
    assert_raises(Work::Invalid) { task("excess") }
  end
end
