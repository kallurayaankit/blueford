class Issue < ApplicationRecord
  STATES = ["Backlog", "In progress", "In review", "Done"].freeze
  PRIORITIES = %w[Low Medium High Urgent].freeze
  KINDS = %w[Task Bug Feature Story Epic].freeze
  FIELDS = %i[title description priority kind status points assignee_id parent_id release_id milestone_id sprint_id].freeze
  belongs_to :project
  belongs_to :parent, class_name: "Issue", optional: true
  belongs_to :assignee, class_name: "User", optional: true
  Plan::KINDS.each { |kind| belongs_to kind.to_sym, class_name: "Plan", optional: true }
  has_many :dependencies
  has_many :blockers, through: :dependencies
  has_many :comments
  has_many :events
  has_many :external_links
  validates :title, presence: true, length: { maximum: 200 }
  validates :description, length: { maximum: 10000 }
  validates :kind, inclusion: { in: KINDS }
  validates :status, inclusion: { in: STATES }
  validates :priority, inclusion: { in: PRIORITIES }
  validates :points, numericality: { only_integer: true, greater_than_or_equal_to: 0, less_than_or_equal_to: 10000 }
  validate do
    next unless project
    ws = project.workspace
    if assignee_id && !ws.users.where(active: true).exists?(assignee_id)
      errors.add(:assignee, "is unavailable")
    end
    Plan::KINDS.each do |kind|
      link = self["#{kind}_id"]
      if link && !ws.plans.where(kind: kind, project_id: [nil, project_id]).exists?(link)
        errors.add(kind, "is unavailable")
      end
    end
    if parent_id && (!ws.issues.exists?(parent_id) || reaches?(parent_id, :hierarchy))
      errors.add(:parent, "is unavailable or creates a cycle")
    end
  end

  def key = "#{project.code}-#{id}"
  def label = "#{key} · #{title}"
  def blocked? = blockers.any? { |item| item.status != "Done" }

  def reaches?(start, graph)
    return false unless id
    seen = Set.new
    frontier = [start]
    until frontier.empty?
      return true if frontier.include?(id)
      seen.merge(frontier)
      targets = graph == :hierarchy ? project.workspace.issues.where(id: frontier).pluck(:parent_id) :
        Dependency.where(issue_id: frontier).pluck(:blocker_id)
      frontier = targets.compact.uniq - seen.to_a
    end
    false
  end
end
