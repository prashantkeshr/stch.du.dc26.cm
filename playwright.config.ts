import { defineConfig } from '@playwright/test';

// Runs against the production build with the installed Edge, so nothing is downloaded.
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:5441', channel: process.env.CI ? 'chrome' : 'msedge', viewport: { width: 1280, height: 800 } },
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:5441', reuseExistingServer: false, timeout: 120_000 },
});
