abort "Test only" unless Rails.env.test?
run = ENV.fetch("BLUEFORD_RUN")
space = Workspace.create!(name: "Browser demo #{run}")
%w[admin viewer importer].each do |role|
  workspace = role == "importer" ? Workspace.create!(name: "Imports #{run}") : space
  workspace.users.find_or_create_by!(email: "#{role}-#{run}@example.test") do |user|
    user.name = role.capitalize
    user.role = role == "viewer" ? "viewer" : "admin"
    user.password = "synthetic-test-pass"
  end
end
