import { defineConfig } from '@playwright/test'
// Only a local preview may receive the synthetic test uploads.
const port = Number(process.env.LENS_TEST_PORT ?? 4193)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid preview port')
const baseURL = 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 45000,
  // Keep the animated room and the dashboard's axe scans out of each other's frame budget.
  workers: 1,
  expect: { timeout: 5000 },
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `node node_modules/vite/bin/vite.js preview --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
})
