class Plan < ApplicationRecord
  KINDS = %w[release sprint milestone].freeze
  belongs_to :workspace
  belongs_to :project, optional: true
  validates :name, presence: true, length: { maximum: 80 }
  validates :kind, inclusion: { in: KINDS }
  validates :capacity, numericality: { only_integer: true, greater_than: 0 }, allow_nil: true
  validate do
    errors.add(:project, "outside workspace") if project_id && project&.workspace_id != workspace_id
    errors.add(:due_on, "precedes its start") if due_on && starts_on && due_on < starts_on
  end

  def items
    workspace.issues.where("#{kind}_id" => id)
  end

  def leaves
    items.where.not(id: items.where.not(parent_id: nil).select(:parent_id))
  end
end
