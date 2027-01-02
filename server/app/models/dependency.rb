class Dependency < ApplicationRecord
  belongs_to :issue
  belongs_to :blocker, class_name: "Issue"
  validate do
    if issue && blocker && (issue.project.workspace_id != blocker.project.workspace_id || issue.reaches?(blocker_id, :dependencies))
      errors.add(:blocker, "is unavailable or creates a cycle")
    end
  end
end
