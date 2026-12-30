class Synchronize
  def initialize(config, link, remote: nil)
    @config, @link = config, link
    @remote = remote || Provider.new(config, link.remote_id)
  end

  def call(request = {})
    @link.with_lock do
      issue = @link.issue.reload
      raise Work::Invalid, "Connection scope changed" if issue.project_id != @config.fetch("project_id")
      actor = issue.project.workspace.users.find(@config.fetch("actor_id"))
      raise Work::Invalid, "Editor access required" unless actor.editor?
      remote = @remote.read
      local = issue.attributes.merge("closed" => issue.status == "Done").slice(*remote.keys)
      snapshot, conflicts, pull, push = @link.snapshot.dup, {}, {}, {}
      remote.each do |field, value|
        ours = local.fetch(field)
        if ours == value
          snapshot[field] = value
          next
        end
        pair = { "local" => ours, "remote" => value }
        decision = if snapshot.key?(field) && snapshot[field] == ours
          "remote"
        elsif snapshot.key?(field) && snapshot[field] == value
          "local"
        elsif request["expected"].is_a?(Hash) && request["expected"][field] == pair && @link.conflicts[field] == pair
          request["resolution"]
        end
        decision = nil if decision == "local" && @config["read_only"]
        case decision
        when "remote"
          pull[field] = value
          snapshot[field] = value
        when "local"
          push[field] = ours
          snapshot[field] = ours
        else
          conflicts[field] = pair
        end
      end
      if push.any?
        raise Work::Stale, "Remote changed during sync" unless @remote.read == remote
        @remote.push(push)
        raise Work::Stale, "Provider has not confirmed the change" unless @remote.read.slice(*push.keys) == push
      end
      if pull.any?
        pull["status"] = pull.delete("closed") ? "Done" : "Backlog" if pull.key?("closed")
        Work.new(actor, origin: @link.source).write(project_id: issue.project_id, id: issue.id,
          version: issue.lock_version, fields: pull)
      end
      @link.update!(snapshot: snapshot, conflicts: conflicts)
    end
  end
end
