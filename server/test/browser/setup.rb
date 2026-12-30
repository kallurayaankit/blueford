abort "Test only" unless Rails.env.test?
space = Workspace.find_or_create_by!(name: "Browser demo")
%w[admin viewer].each do |role|
  space.users.find_or_create_by!(email: "#{role}@example.test") do |user|
    user.name = role.capitalize
    user.role = role
    user.password = "synthetic-test-pass"
  end
end
