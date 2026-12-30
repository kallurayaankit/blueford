class ExternalLink < ApplicationRecord
  belongs_to :issue

  def review_key
    Digest::SHA256.hexdigest(conflicts.to_json)
  end
end
