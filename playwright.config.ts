import { defineConfig } from '@playwright/test'

const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4180'
export default defineConfig({
  testDir: 'tests',
  use: {
    baseURL,
    channel: process.env.BROWSER_CHANNEL,
    viewport: { width: 1366, height: 820 },
    screenshot: 'only-on-failure',
  },
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port 4180 --strictPort',
        url: baseURL,
        reuseExistingServer: true,
      },
  workers: 2,
})
