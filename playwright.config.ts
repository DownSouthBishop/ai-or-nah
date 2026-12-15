import { ADULT } from './e2e/age'
import { defineConfig, devices } from '@playwright/test'

// Uses the installed Chrome (no browser download). Runs against the dev server + hosted backend.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // Every answer is a live round trip to the hosted backend; 5s (the default) flaked on slow responses.
  expect: { timeout: 10_000 },
  use: {
    ...devices['Pixel 7'],
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:5173',
    timezoneId: 'UTC', // "today" must match the daily set built on the server
    permissions: ['clipboard-read', 'clipboard-write'],
    storageState: ADULT,
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: true,
  },
})
