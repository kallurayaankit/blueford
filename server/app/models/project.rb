class Project < ApplicationRecord
  belongs_to :workspace
  has_many :issues
  has_many :plans
  normalizes :code, with: ->(value) { value.strip.upcase }
  validates :code, format: { with: /\A[A-Z][A-Z0-9]{1,5}\z/ }, uniqueness: { scope: :workspace_id }
  validates :name, presence: true, length: { maximum: 80 }
  validates :description, length: { maximum: 500 }
end
