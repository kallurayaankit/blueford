class Work
  class Invalid < StandardError; end
  class Stale < Invalid; end

  def initialize(user, origin: "blueford")
    @user, @origin = user, origin
    @ws = user.workspace
  end

  # Every graph mutation takes the same workspace lock. This serializes cycle and WIP checks.
  def write(project_id:, fields:, id: nil, version: nil, blockers: nil, legacy: {})
    @ws.with_lock do
      raise Invalid, "Editor access required" unless @user.reload.editor? && @user.workspace_id == @ws.id
      project = @ws.projects.find(project_id)
      issue = id ? project.issues.find(id) : project.issues.new
      if id && issue.lock_version.to_s != version.to_s
        raise Stale, "This issue changed. Reload it before saving."
      end
      issue.assign_attributes(fields.to_h.symbolize_keys.slice(*Issue::FIELDS))
      issue.assign_attributes(legacy.slice(:legacy_key, :legacy_assignee)) if @origin == "import"
      limit = project.limits[issue.status].to_i
      if limit.positive? && (issue.new_record? || issue.will_save_change_to_status?) &&
          project.issues.where(status: issue.status).count >= limit
        raise Invalid, "The column has reached its work limit."
      end
      changes = issue.changes.keys
      issue.updated_at = Time.current
      issue.save!
      unless blockers.nil?
        requested = Array(blockers).compact_blank.map(&:to_s).uniq
        selected = @ws.issues.where(id: requested).to_a
        raise Invalid, "Invalid dependency" unless selected.size == requested.size
        issue.dependencies.delete_all
        selected.each { |blocker| issue.dependencies.create!(blocker: blocker) }
        changes << "blockers"
      end
      emit(issue, id ? "issue.updated.v1" : "issue.created.v1", changes)
      issue
    end
  end

  def comment(id, body)
    @ws.with_lock do
      raise Invalid, "Editor access required" unless @user.reload.editor?
      issue = @ws.issues.find(id)
      comment = issue.comments.create!(user: @user, body: body)
      emit(issue, "comment.created.v1", ["comments"], comment_id: comment.id)
    end
  end

  private

  def emit(issue, topic, fields, **extra)
    event = @ws.events.create!(user: @user, issue: issue, topic: topic, origin: @origin,
      payload: { version: issue.lock_version, project_id: issue.project_id, changed: fields }.merge(extra))
    Extensions.targets(event).each do |target|
      event.deliveries.create!(target: target, available_at: Time.current)
    end
  end
end
