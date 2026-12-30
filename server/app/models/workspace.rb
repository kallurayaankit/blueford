class Workspace < ApplicationRecord
  has_many :users
  has_many :projects
  has_many :issues, through: :projects
  has_many :plans
  has_many :events
  validates :name, presence: true, length: { maximum: 90 }
end
