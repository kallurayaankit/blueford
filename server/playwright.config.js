import { defineConfig } from '@playwright/test';
process.env.BLUEFORD_RUN ||= Date.now().toString(36);
export default defineConfig({
  testDir: './test/browser',
  workers: 1,
  timeout: 45000,
  expect: {timeout:7000},
  use: { actionTimeout: 7000, baseURL: 'http://127.0.0.1:3322' },
  webServer: {
    command: 'bundle exec ruby bin/rails runner test/browser/setup.rb && bundle exec ruby bin/rails server -b 127.0.0.1 -p 3322',
    url: 'http://127.0.0.1:3322/ready',
    reuseExistingServer: false,
    env: { RAILS_ENV: 'test', BLUEFORD_RUN: process.env.BLUEFORD_RUN }
  }
});
