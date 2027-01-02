class ApplicationController < ActionController::Base
  protect_from_forgery with: :exception
  before_action :authenticate
  before_action { response.headers["Cache-Control"] = "private, no-store" }
  rescue_from ActiveRecord::RecordNotFound, with: -> { head :not_found }
  rescue_from ActiveRecord::RecordInvalid, ActiveRecord::RecordNotUnique, Work::Invalid, ActiveRecord::StaleObjectError do |error|
    message = case error
    when ActiveRecord::RecordInvalid then error.record.errors.full_messages.join(", ")
    when Work::Invalid then error.message
    when ActiveRecord::StaleObjectError then "Record changed. Reload to continue."
    else "That record already exists."
    end
    respond_to do |format|
      format.html { redirect_to root_path, alert: message, status: :see_other }
      format.json { render json: { error: message }, status: :conflict }
    end
  end

  private

  def authenticate
    @me = User.find_by(id: session[:uid], active: true)
    unless @me
      request.format.json? || request.path.start_with?("/api/") ? head(:unauthorized) : redirect_to(login_path)
      return
    end
    @workspace = @me.workspace
  end
end
