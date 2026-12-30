class Event < ApplicationRecord
  belongs_to :workspace
  belongs_to :user, optional: true
  belongs_to :issue
  has_many :deliveries

  def envelope
    { event_id: id, event_type: topic, entity_id: issue_id, workspace_id: workspace_id,
      source: origin, occurred_at: created_at.iso8601(6), data: payload }
  end
end
