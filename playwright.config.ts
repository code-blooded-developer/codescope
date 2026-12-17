import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './playwright',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:3001',
    channel: 'chrome',
    headless: true,
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'node packages/server/dist/index.js',
    url: 'http://127.0.0.1:3001/api/health',
    reuseExistingServer: true,
    timeout: 30000
  }
});
