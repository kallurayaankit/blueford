namespace :blueford do
  desc "Verify server prerequisites"
  task preflight: :environment do
    abort "PostgreSQL 15+ required" if ActiveRecord::Base.connection.database_version < 150000
    ActiveRecord::Migration.check_all_pending!
    puts "Ready for Rails #{Rails.version} and Ruby #{RUBY_VERSION}"
  end
end
