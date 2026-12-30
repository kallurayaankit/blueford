FROM ruby:4.0-slim AS build
WORKDIR /app
ENV BUNDLE_PATH=/usr/local/bundle BUNDLE_DEPLOYMENT=1 BUNDLE_WITHOUT=test
RUN apt-get update && apt-get install -y --no-install-recommends build-essential libpq-dev libyaml-dev pkg-config && rm -rf /var/lib/apt/lists/*
COPY Gemfile Gemfile.lock ./
RUN bundle install

FROM ruby:4.0-slim
RUN apt-get update && apt-get install -y --no-install-recommends libpq5 && rm -rf /var/lib/apt/lists/* && useradd --create-home blueford
WORKDIR /app
ENV RAILS_ENV=production BUNDLE_PATH=/usr/local/bundle BUNDLE_DEPLOYMENT=1 BUNDLE_WITHOUT=test
COPY --from=build /usr/local/bundle /usr/local/bundle
COPY --chown=blueford:blueford . .
RUN mkdir -p tmp/pids log && chown -R blueford:blueford tmp log
USER blueford
EXPOSE 3000
CMD ["bundle","exec","ruby","bin/rails","server","-b","0.0.0.0","-p","3000"]
