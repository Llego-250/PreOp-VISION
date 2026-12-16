import { defineConfig, devices } from '@playwright/test';

// TC-22 viewports (1440 / 1024 / 375) and TC-23 browser matrix.
// E2E_PORT runs the tests on their own dev server, leaving one already on :5173 alone.
const port = Number(process.env.E2E_PORT ?? 5173);
const devScript = process.env.E2E_LIVE_BACKEND === '1' ? 'dev' : 'dev:mock';

export default defineConfig({
  testDir: './e2e',
  // One worker: the tests share one dev server and WebGL may be software-rendered in CI.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        launchOptions: {
          // Use the real GPU for WebGL when there is one: on an Intel UHD 620 the simulator
          // measured 44.9 fps this way and 0.7 fps in software WebGL (SwiftShader), the
          // headless default. The last flag keeps SwiftShader as the fallback on GPU-less CI.
          args: [
            '--enable-gpu',
            '--use-angle=gl',
            '--ignore-gpu-blocklist',
            '--enable-unsafe-swiftshader',
            // A synthetic camera for the webcam hand-tracking test, with no permission prompt.
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
          ],
          // Optional: point at an already-installed browser build (e.g. PW_CHROMIUM_PATH=/path/to/chrome).
          ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
        },
      },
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
    command: `npm run ${devScript} -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
});
