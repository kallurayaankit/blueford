class SessionsController < ApplicationController
  skip_before_action :authenticate
  rate_limit to: 12, within: 1.minute, only: :create, store: ActiveSupport::Cache::MemoryStore.new

  def new
  end

  def create
    user = User.authenticate_by(email: params[:email].to_s, password: params[:password].to_s)
    if user&.active
      reset_session
      session[:uid] = user.id
      redirect_to root_path, status: :see_other
    else
      flash.now[:alert] = "Check your email and password."
      render :new, status: :unprocessable_content
    end
  end

  def destroy
    reset_session
    redirect_to login_path, status: :see_other
  end
end
