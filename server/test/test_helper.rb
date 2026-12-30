ENV["RAILS_ENV"] = "test"
require_relative "../config/environment"
require "rails/test_help"

class ActiveSupport::TestCase
  def setup
    @space = Workspace.create!(name: "Demo")
    @admin = @space.users.create!(name: "Admin", email: "admin@example.test", role: "admin", password: "demo-password-001")
    @project = @space.projects.create!(name: "Studio", code: "STU")
    @work = Work.new(@admin)
  end

  def task(title, **attributes)
    @work.write(project_id: @project.id, fields: { title: title }.merge(attributes))
  end
end
