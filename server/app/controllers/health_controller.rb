class HealthController < ActionController::API
  def ready
    Workspace.limit(1).pluck(:id)
    head :ok
  rescue ActiveRecord::ActiveRecordError
    head :service_unavailable
  end
end
