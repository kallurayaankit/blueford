require "net/http"

class Dispatcher
  DELAYS = [30, 120, 600, 1800, 7200].freeze

  def self.tick
    [Receipt, Delivery].map { |model| run_one(model) }.any?
  end

  def self.run_one(model)
    # Row lock is held until acknowledgement. Worker crashes release the lock for replay.
    model.transaction do
      job = model.where(state: "pending", available_at: ..Time.current).order(:available_at, :id)
        .lock("FOR UPDATE SKIP LOCKED").first
      next false unless job
      name = job.is_a?(Receipt) ? job.source : job.target
      config = Extensions.all[name]
      if !config || config["disabled"]
        job.update!(available_at: 5.minutes.from_now)
        next true
      end
      begin
        model.transaction(requires_new: true) do
          if job.is_a?(Receipt) && config["kind"] == "bridge"
            apply_bridge(job, config)
          elsif job.is_a?(Receipt)
            link = ExternalLink.find_by!(source: name, remote_id: job.payload.fetch("remote_id"))
            Synchronize.new(config, link).call(job.payload)
          elsif job.event.issue.project_id != config["project_id"]
            raise Work::Invalid, "Project mismatch"
          elsif config["kind"] == "webhook"
            Transport.deliver(config, job.event)
          else
            Synchronize.new(config, job.event.issue.external_links.find_by!(source: name)).call
          end
        end
        job.update!(state: "sent", last_error: nil)
      rescue StandardError => error
        fail_job(job, error)
      end
      true
    end
  end

  def self.apply_bridge(job, config)
    payload = job.payload
    project = Project.find(config.fetch("project_id"))
    actor = project.workspace.users.find(config.fetch("actor_id"))
    command = Work.new(actor, origin: job.source)
    issue = project.issues.find(payload.fetch("issue_id"))
    operation = payload.fetch("operation")
    raise Work::Invalid, "Operation disabled" unless config.fetch("operations").include?(operation)
    if operation == "comment"
      command.comment(issue.id, payload.fetch("body"))
    elsif operation == "status"
      command.write(id: issue.id, project_id: project.id, version: payload.fetch("version"),
        fields: { status: payload.fetch("status") })
    else
      raise Work::Invalid, "Invalid operation"
    end
  end

  def self.fail_job(job, error)
    retryable = case error
    when Transport::Failure then [408, 409, 425, 429].include?(error.status) || error.status >= 500
    when Work::Stale, Timeout::Error, IOError, SocketError, SystemCallError, ActiveRecord::Deadlocked then true
    else false
    end
    wait = DELAYS[job.attempts]
    state = wait && retryable ? "pending" : "dead"
    delay = [wait.to_i + rand(10), error.is_a?(Transport::Failure) ? error.delay.to_i : 0].max
    code = error.is_a?(Transport::Failure) ? "HTTP #{error.status}" : error.class.name
    job.update!(attempts: job.attempts + 1, state: state, last_error: code, available_at: delay.seconds.from_now)
    Rails.logger.warn("Blueford #{job.class.name} #{job.id} #{state} #{code}")
  end

  def self.reconcile
    window = Time.now.to_i / 900
    configs = Extensions.all
    ExternalLink.find_each do |link|
      config = configs[link.source]
      next unless config && !config["disabled"]
      Receipt.create_or_find_by!(source: link.source, external_id: "poll:#{link.id}:#{window}") do |row|
        row.payload = { remote_id: link.remote_id }
        row.available_at = Time.current
      end
    end
  end
end
