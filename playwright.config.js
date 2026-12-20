import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:4183', headless: true, trace: 'retain-on-failure', screenshot: 'only-on-failure', launchOptions: process.env.BLUEFORD_BROWSER ? { executablePath: process.env.BLUEFORD_BROWSER } : {} },
  webServer: { command: 'npm start', env: { PORT: '4183' }, url: 'http://127.0.0.1:4183', reuseExistingServer: !process.env.CI },
});
