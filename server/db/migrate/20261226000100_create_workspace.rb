class CreateWorkspace < ActiveRecord::Migration[8.1]
  def change
    create_table :workspaces do |t|
      t.string :name, null: false
      t.timestamps
    end
    create_table :users do |t|
      t.references :workspace, foreign_key: true, null: false
      t.string :email, null: false, index: { unique: true }
      t.string :name, null: false
      t.string :password_digest, null: false
      t.string :role, null: false, default: "viewer"
      t.boolean :active, default: true, null: false
      t.jsonb :saved_views, default: {}, null: false
      t.timestamps
    end
    create_table :projects do |t|
      t.references :workspace, foreign_key: true, null: false
      t.string :name, null: false
      t.string :code, null: false
      t.text :description
      t.jsonb :limits, default: {}, null: false
      t.timestamps
      t.index [:workspace_id, :code], unique: true
    end
    create_table :plans do |t|
      t.references :workspace, foreign_key: true, null: false
      t.references :project, foreign_key: true
      t.string :name, null: false
      t.string :kind, null: false
      t.date :starts_on
      t.date :due_on
      t.text :description
      t.integer :capacity
      t.timestamps
    end
    create_table :issues do |t|
      t.references :project, foreign_key: true, null: false
      t.references :assignee, foreign_key: { to_table: :users }
      t.references :parent, foreign_key: { to_table: :issues }
      %i[release sprint milestone].each { |k| t.references k, foreign_key: { to_table: :plans } }
      t.string :title, null: false
      t.string :kind, null: false, default: "Task"
      t.string :status, null: false, default: "Backlog"
      t.string :priority, null: false, default: "Medium"
      t.integer :points, default: 1, null: false
      t.text :description, default: "", null: false
      t.string :legacy_key
      t.string :legacy_assignee
      t.integer :lock_version, default: 0, null: false
      t.timestamps
      t.index [:project_id, :status]
    end
    create_table :dependencies do |t|
      t.references :issue, foreign_key: true, null: false
      t.references :blocker, foreign_key: { to_table: :issues }, null: false
      t.index [:issue_id, :blocker_id], unique: true
      t.check_constraint "issue_id <> blocker_id"
    end
    create_table :comments do |t|
      t.references :issue, foreign_key: true, null: false
      t.references :user, foreign_key: true
      t.text :body, null: false
      t.timestamps
    end
    create_table :events do |t|
      t.references :workspace, foreign_key: true, null: false
      t.references :user, foreign_key: true
      t.references :issue, foreign_key: true, null: false
      t.string :topic, null: false
      t.string :origin, null: false
      t.jsonb :payload, null: false
      t.timestamps
    end
    create_table :deliveries do |t|
      t.references :event, foreign_key: true, null: false
      t.string :target, null: false
      t.string :state, default: "pending", null: false
      t.integer :attempts, default: 0, null: false
      t.datetime :available_at, null: false
      t.string :last_error
      t.timestamps
      t.index [:event_id, :target], unique: true
      t.index [:state, :available_at]
    end
    create_table :receipts do |t|
      t.string :source, null: false
      t.string :external_id, null: false
      t.jsonb :payload, null: false
      t.string :state, default: "pending", null: false
      t.datetime :available_at, null: false
      t.integer :attempts, default: 0, null: false
      t.string :last_error
      t.timestamps
      t.index [:source, :external_id], unique: true
    end
    create_table :external_links do |t|
      t.references :issue, foreign_key: true, null: false
      t.string :source, null: false
      t.string :remote_id, null: false
      t.jsonb :snapshot, default: {}, null: false
      t.jsonb :conflicts, default: {}, null: false
      t.timestamps
      t.index [:source, :remote_id], unique: true
      t.index [:source, :issue_id], unique: true
    end
    create_table :imports do |t|
      t.references :workspace, foreign_key: true, null: false
      t.string :fingerprint, null: false
      t.timestamps
      t.index [:workspace_id, :fingerprint], unique: true
    end
  end
end
