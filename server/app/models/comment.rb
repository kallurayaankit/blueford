class Comment < ApplicationRecord
  belongs_to :issue
  belongs_to :user, optional: true
  validates :body, presence: true, length: { maximum: 4000 }
end
