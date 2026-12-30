class BoardController < ApplicationController
  FILTERS = %i[project_id status priority kind assignee_id q view plan_id].freeze
  before_action :editor_only, only: %i[write plan comment]
  before_action :admin_only, only: %i[member project import sync]

  def index
    @projects = @workspace.projects.order(:name).to_a
    @project = params[:project_id].present? ? @workspace.projects.find(params[:project_id]) : nil
    @members = @workspace.users.where(active: true).order(:name)
    @plans = @workspace.plans.order(:due_on, :name)
    @filters = params.permit(*FILTERS).to_h.compact_blank
    @view = @filters["view"].presence_in(%w[list roadmap activity manage mine]) || "board"
    @all = @workspace.issues.includes(:project).order(:id)
    scope = @project ? @project.issues : @workspace.issues
    scope = scope.where(assignee: @me) if @view == "mine"
    scope = scope.where(@filters.slice("status", "priority", "kind", "assignee_id"))
    if @filters["plan_id"]
      plan = @workspace.plans.find(@filters["plan_id"])
      scope = scope.where("#{plan.kind}_id" => plan.id)
    end
    if @filters["q"]
      term = "%#{ActiveRecord::Base.sanitize_sql_like(@filters["q"].first(150))}%"
      scope = scope.where("issues.title ILIKE ? OR issues.description ILIKE ?", term, term)
    end
    @total = scope.count
    @page = params[:page].to_i.clamp(1, 100000)
    @issues = scope.includes(:project, :assignee, :blockers, :sprint, :milestone, :release).order(id: :desc).offset((@page-1)*100).limit(100).to_a
    @issue = @workspace.issues.find(params[:issue]) if params[:issue].present?
    @events = @workspace.events.includes(:issue, :user).order(id: :desc).limit(80)
    @events = @events.where(issue_id: @project.issues.select(:id)) if @project
  end

  def save_view
    name = params[:name].to_s.strip
    raise Work::Invalid, "Name your view (1–40 characters)." unless name.size.between?(1,40)
    @me.with_lock do
      views = @me.saved_views.dup
      params[:remove] ? views.delete(name) : views[name] = params.permit(*FILTERS).to_h.compact_blank
      raise Work::Invalid, "Save up to 20 views." if views.size > 20
      @me.update!(saved_views: views)
    end
    back("Views updated")
  end

  def project
    limits = Issue::STATES.index_with { |s| params.fetch(:limits, {})[s].to_i.clamp(0, 10000) }
    project = params[:id].present? ? @workspace.projects.find(params[:id]) : @workspace.projects.new(params.permit(:code, :name, :description))
    project.update!(limits: limits)
    redirect_to root_path(project_id: project.id), status: :see_other
  end

  def member
    if params[:id].present?
      member = @workspace.users.find(params[:id])
      raise Work::Invalid, "You cannot change your own access here." if member == @me
      member.update!(role: params[:role], active: params[:active] == "1")
    else
      @workspace.users.create!(params.permit(:name, :email, :password, :role))
    end
    back("Access updated")
  end

  def plan
    record = if params[:id].present?
      @workspace.plans.find(params[:id])
    else
      @workspace.plans.new(params.permit(:kind, :project_id))
    end
    record.with_lock do
      if record.persisted? && record.updated_at.iso8601(6) != params[:revision]
        raise Work::Stale, "This plan changed. Reload before saving."
      end
      record.update!(params.permit(:name, :starts_on, :due_on, :capacity, :description))
    end
    redirect_to root_path(view: "roadmap"), status: :see_other
  end

  def write
    issue = Work.new(@me).write(id: params[:id], project_id: params.require(:project_id),
      version: params[:lock_version], fields: params.permit(*Issue::FIELDS), blockers: params.permit(blockers: [])[:blockers])
    respond_to do |f|
      f.json { render json: issue.as_json(only: [:id, :lock_version, :status]) }
      f.html { redirect_to root_path(project_id: issue.project_id, issue: issue.id), status: :see_other, notice: "Issue saved" }
    end
  end

  def comment
    Work.new(@me).comment(params[:id], params[:body].to_s)
    back("Comment added")
  end

  def import
    file = params.require(:file)
    raise Work::Invalid, "Choose a JSON file up to 5 MB." unless file.respond_to?(:size) && file.respond_to?(:read) && file.size <= 5.megabytes
    ImportLocal.new(@me).call(file.read)
    redirect_to root_path, notice: "Local workspace imported", status: :see_other
  end

  def sync
    issue = @workspace.issues.find(params[:id])
    config = Extensions.all.fetch(params[:source].to_s, {})
    raise Work::Invalid, "Connection unavailable" if config["disabled"] || %w[webhook bridge].include?(config["kind"]) || config["project_id"] != issue.project_id
    remote = params[:remote_id].to_s
    raise Work::Invalid, "Enter the numeric external ID" unless remote.match?(/\A[1-9]\d{0,18}\z/)
    unless params[:resolution].blank? || %w[local remote].include?(params[:resolution])
      raise Work::Invalid, "Unknown conflict resolution"
    end
    link = issue.external_links.find_or_initialize_by(source: params[:source])
    raise Work::Invalid, "This issue is already linked." if link.persisted? && link.remote_id != remote
    raise Work::Stale, "Conflicts changed. Review again." if params[:resolution].present? && params[:review] != link.review_key
    link.remote_id = remote
    ExternalLink.transaction do
      link.save!
      Receipt.create!(source: link.source, external_id: SecureRandom.uuid, available_at: Time.current,
        payload: { remote_id: remote, resolution: params[:resolution], expected: link.conflicts })
    end
    back("Sync queued")
  end

  def export
    output = case params[:collection]
    when "issues" then @workspace.issues
    when "projects" then @workspace.projects
    when "plans" then @workspace.plans
    when "releases" then @workspace.plans.where(kind: "release")
    when "dependencies" then Dependency.where(issue_id: @workspace.issues.select(:id))
    when "events" then @workspace.events
    else return head :not_found
    end
    records = output.where("#{output.table_name}.id > ?", params[:after].to_i).order(:id).limit(500).to_a
    rows = records.map do |record|
      if record.is_a?(Event)
        record.envelope
      else
        record.attributes.except("description", "legacy_assignee")
      end
    end
    response.set_header("X-Next-Cursor", records.last.id.to_s) if records.any?
    if params[:format] == "jsonl"
      send_data rows.map(&:to_json).join("\n") + (rows.any? ? "\n" : ""), filename: "#{params[:collection]}.jsonl", type: "application/x-ndjson"
    else
      render json: { schema_version: 1, records: rows, next_cursor: records.last&.id }
    end
  end

  private

  def editor_only
    head :forbidden unless @me.editor?
  end

  def admin_only
    head :forbidden unless @me.admin?
  end

  def back(message)
    redirect_back fallback_location: root_path, allow_other_host: false, notice: message, status: :see_other
  end
end
