class User < ApplicationRecord
  belongs_to :workspace
  has_secure_password reset_token: false
  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :email, format: { with: URI::MailTo::EMAIL_REGEXP }, uniqueness: true
  validates :name, presence: true, length: { maximum: 80 }
  validates :role, inclusion: { in: %w[admin editor viewer] }
  validates :password, length: { minimum: 12 }, allow_nil: true

  def admin? = active && role == "admin"
  def editor? = active && role.in?(%w[admin editor])
end
