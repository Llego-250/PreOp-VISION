import { defineConfig, devices } from '@playwright/test';

// TC-22 viewports (1440 / 1024 / 375) and TC-23 browser matrix.
export default defineConfig({
  testDir: './e2e',
  // One worker: the tests share one dev server and WebGL may be software-rendered in CI.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    // Optional: point at an already-installed browser build (e.g. PW_CHROMIUM_PATH=/path/to/chrome).
    launchOptions: process.env.PW_CHROMIUM_PATH
      ? { executablePath: process.env.PW_CHROMIUM_PATH }
      : {},
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: process.env.E2E_LIVE_BACKEND === '1' ? 'npm run dev' : 'npm run dev:mock',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
});
