namespace :blueford do
  desc "Create an isolated workspace and its first administrator"
  task bootstrap: :environment do
    email = ENV.fetch("ADMIN_EMAIL")
    name = ENV.fetch("WORKSPACE_NAME")
    require "io/console"
    password = ENV["ADMIN_PASSWORD"].presence || IO.console&.getpass("Initial password (12+ characters): ")
    abort "An administrator password is required" unless password.present?
    Workspace.transaction do
      ws = Workspace.create!(name: name)
      ws.users.create!(name: ENV.fetch("ADMIN_NAME", "Administrator"), email: email, password: password, role: "admin")
      puts "Created workspace #{ws.id}"
    end
  end

  desc "Read-only compatibility and schema gate. Set STAGE=before for a pending upgrade."
  task preflight: :environment do
    db = ActiveRecord::Base.connection
    abort "PostgreSQL 15+ required" if db.database_version < 150000
    abort "Requires Rails 8.1" unless Rails.version.start_with?("8.1.")
    abort "Use a randomly generated secret of at least 64 characters" if Rails.env.production? && ENV.fetch("SECRET_KEY_BASE").size < 64
    configs = Extensions.all
    installed = ActiveRecord::Base.connection_pool.migration_context.get_all_versions
    known = ActiveRecord::Base.connection_pool.migration_context.migrations.map(&:version)
    abort "Unknown schema versions: #{installed - known}" if (installed - known).any?
    if ENV["STAGE"] == "before"
      puts "Pending migrations: #{known - installed}"
    else
      ActiveRecord::Migration.check_all_pending!
      {issues: %w[project_id lock_version status], events: %w[workspace_id payload topic],
       receipts: %w[source external_id], deliveries: %w[event_id state available_at],
       external_links: %w[remote_id snapshot conflicts]}.each do |table, columns|
        abort "Missing columns on #{table}" unless (columns - db.columns(table).map(&:name)).empty?
      end
      configs.each do |name, cfg|
        next if cfg["disabled"]
        project = Project.find(cfg["project_id"])
        next if cfg["kind"] == "webhook"
        actor = project.workspace.users.find(cfg.fetch("actor_id"))
        abort "Inactive or unauthorized integration actor for #{name}" unless actor.editor?
      end
    end
    puts "Validated #{configs.size} extension manifests, Rails #{Rails.version}, Ruby #{RUBY_VERSION}"
  end

  desc "Drain the durable event queues and reconcile every 15 minutes"
  task worker: :environment do
    stopping = false
    %w[TERM INT].each { |signal| Signal.trap(signal) { stopping = true } }
    window = nil
    until stopping
      current = Time.now.to_i / 900
      if current != window
        Dispatcher.reconcile
        window = current
      end
      sleep 1 unless Dispatcher.tick
    end
  end

  desc "Report queue counts and dead letters without payloads"
  task queues: :environment do
    [Delivery, Receipt].each do |model|
      puts "#{model}: #{model.group(:state).count.inspect}"
      model.where(state: "dead").limit(50).each { |job| puts "#{model} #{job.id}: #{job.last_error}" }
    end
  end

  desc "Replay one dead letter with KIND=Delivery or Receipt and ID"
  task replay: :environment do
    model = { "Delivery" => Delivery, "Receipt" => Receipt }.fetch(ENV.fetch("KIND"))
    model.transaction do
      model.lock.where(state: "dead").find(ENV.fetch("ID")).update!(state: "pending", available_at: Time.current, attempts: 0)
    end
  end
end
