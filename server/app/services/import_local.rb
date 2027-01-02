require "digest"

class ImportLocal
  def initialize(user)
    @user, @workspace = user, user.workspace
  end

  def call(raw)
    raise Work::Invalid, "Admin required" unless @user.admin?
    data = JSON.parse(raw)
    invalid! unless data.is_a?(Hash) && data["version"] == 1
    %w[projects milestones issues].each do |key|
      records = data.fetch(key)
      invalid! unless records.is_a?(Array) && records.all? { |r| r.is_a?(Hash) && r["id"].is_a?(String) && r["id"].present? } &&
        records.pluck("id").uniq.length == records.length
    end
    invalid! if data["projects"].empty? || data["issues"].pluck("number").uniq.length != data["issues"].length
    @workspace.with_lock do
      Import.create!(workspace: @workspace, fingerprint: Digest::SHA256.hexdigest(raw))
      projects = data["projects"].to_h do |p|
        [p["id"], @workspace.projects.create!(code: p.fetch("key"), name: p.fetch("name"), description: p["description"])]
      end
      plans = data["milestones"].to_h do |m|
        iso = m.fetch("due")
        date = Date.iso8601(iso) if iso.present?
        [m["id"], @workspace.plans.create!(kind: "milestone", name: m.fetch("name"),
          project: projects.fetch(m.fetch("projectId")), due_on: date, description: m["description"])]
      end
      data["issues"].each { |row| import_issue(row, projects, plans) }
    end
  rescue JSON::ParserError, KeyError, TypeError, ArgumentError, ActiveRecord::RangeError, NoMethodError
    invalid!
  end

  private

  def invalid!
    raise Work::Invalid, "Invalid Blueford Local export. No changes were saved."
  end

  def import_issue(row, projects, plans)
    project = projects.fetch(row.fetch("projectId"))
    invalid! unless row["number"].is_a?(Integer) && row["number"].positive? && row["assignee"].is_a?(String)
    milestone = plans.fetch(row["milestoneId"]) if row.fetch("milestoneId").present?
    attributes = { title: row.fetch("title"), description: row.fetch("description"), status: row.fetch("status"),
      priority: row.fetch("priority"), kind: row.fetch("type"), milestone_id: milestone&.id }
    issue = Work.new(@user, origin: "import").write(project_id: project.id, fields: attributes,
      legacy: { legacy_key: "#{project.code}-#{row["number"]}", legacy_assignee: row["assignee"] })
    issue.update_columns(created_at: Time.iso8601(row.fetch("createdAt")), updated_at: Time.iso8601(row.fetch("updatedAt")))
    row.fetch("comments").each do |c|
      issue.comments.create!(body: c.fetch("text"), created_at: Time.iso8601(c.fetch("at")))
    end
    row.fetch("activity").each do |entry|
      text = entry.fetch("text")
      invalid! unless text.is_a?(String) && text.length.between?(1,2000)
      @workspace.events.create!(issue: issue, origin: "import", topic: "history.imported.v1",
        payload: { text: text }, created_at: Time.iso8601(entry.fetch("at")))
    end
  end
end
