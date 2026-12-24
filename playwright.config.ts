import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

// Claude's cloud machines have no Chrome, only this Chromium; everywhere else, the installed Chrome.
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium'

export default defineConfig({
  testDir: 'e2e',
  // Its own folder: Playwright empties its output folder on every run, and the device smoke tests
  // keep their results next to it (test-results/ios-smoke, test-results/android-smoke).
  outputDir: 'test-results/e2e',
  timeout: 180_000,
  use: {
    baseURL: 'http://127.0.0.1:5299',
    ...(existsSync(CLOUD_CHROMIUM)
      ? { launchOptions: { executablePath: CLOUD_CHROMIUM } }
      : { channel: 'chrome' }),
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
  },
  webServer: {
    command: 'npx vite --port 5299 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:5299',
    reuseExistingServer: true,
  },
})
