/**
 * Measures the simulator's render rate and main-thread blocking with webcam hand tracking on
 * (SRS v2.1 SIM-004, addendum §4). Chromium's fake camera supplies the video: a test
 * pattern, so no hand is found and MediaPipe runs palm detection on every frame.
 *
 * Start a mock dev server first, then run:
 *   npm run dev:mock -- --port 5181 --strictPort
 *   node scripts/measure-webcam-worker.mjs [label] [baseUrl]
 * PW_CHROMIUM_PATH=/path/to/chrome selects a browser build, as in playwright.config.ts.
 */
import { chromium } from '@playwright/test';

const [label = 'run', base = 'http://localhost:5181'] = process.argv.slice(2);
const browser = await chromium.launch({
  ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
  args: [
    '--enable-gpu',
    '--use-angle=gl',
    '--ignore-gpu-blocklist',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
  ],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.grantPermissions(['camera'], { origin: base });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 200)));
page.on('pageerror', (e) => consoleErrors.push(String(e).slice(0, 200)));
await page.addInitScript(() => {
  if (!sessionStorage.getItem('pv.e2e')) {
    localStorage.removeItem('pv.mockdb.v1');
    sessionStorage.setItem('pv.e2e', '1');
  }
});
await page.goto(`${base}/signin`);
await page.getByLabel('Email').fill('learner@example.org');
await page.getByLabel('Password', { exact: true }).fill('preop-demo-2026');
await page.getByRole('button', { name: /^sign in$/i }).click();
await page.waitForURL(/dashboard/);
await page.goto(`${base}/simulator`);
await page
  .getByRole('group', { name: 'Input control mode' })
  .getByRole('button', { name: /Webcam/ })
  .click({ timeout: 60000 });
await page.getByRole('button', { name: 'Begin Simulated Procedure' }).click();
const status = page.getByLabel('Simulator status');
await status
  .filter({ hasText: /MediaPipe \(|Hand tracked|Hand worker \d|error/i })
  .waitFor({ timeout: 90000 });
await page.waitForTimeout(3000);

const stats = await page.evaluate(async () => {
  const longTasks = [];
  const obs = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) longTasks.push(e.duration);
  });
  obs.observe({ type: 'longtask', buffered: false });
  const frameGaps = [];
  const statusTexts = new Set();
  const t0 = performance.now();
  let last = t0;
  await new Promise((resolve) => {
    const tick = (now) => {
      frameGaps.push(now - last);
      last = now;
      const s = document.querySelector('[aria-label="Simulator status"]')?.textContent ?? '';
      // Matches both the old main-thread status and the worker status, for before/after runs.
      const m =
        s.match(/(MediaPipe|Hand tracked)[^·]*\(([\d.]+) ms\)/) ??
        s.match(/Hand worker ()([\d.]+) ms/);
      if (m) statusTexts.add(Number(m[2]));
      if (now - t0 < 10000) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  obs.disconnect();
  const elapsed = performance.now() - t0;
  const sorted = [...frameGaps].sort((a, b) => a - b);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const infer = [...statusTexts].sort((a, b) => a - b);
  return {
    fps: +((frameGaps.length * 1000) / elapsed).toFixed(1),
    frameGapMs: {
      p50: +pct(0.5).toFixed(1),
      p95: +pct(0.95).toFixed(1),
      max: +sorted.at(-1).toFixed(1),
    },
    longTasks: {
      count: longTasks.length,
      totalMs: Math.round(longTasks.reduce((a, b) => a + b, 0)),
    },
    inferMsSamples: infer,
  };
});
const pip = await page
  .getByLabel('Webcam hand tracking preview')
  .evaluate((el) => ({ ...el.dataset }));
console.log(
  JSON.stringify({
    label,
    pip,
    status: (await status.innerText()).replace(/\s+/g, ' '),
    ...stats,
    consoleErrors: consoleErrors.slice(0, 5),
  }),
);
await browser.close();
