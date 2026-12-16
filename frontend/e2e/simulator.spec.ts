/**
 * End-to-end checks for the Open Appendectomy simulator (SRS v2.1 SIM-001…SIM-006).
 *
 * Most runs use the keyboard path: tool hotkeys 1–8 plus the "Operate on a structure"
 * buttons, which go through the same procedure rules as a webcam or mouse action. The
 * mouse tests aim the real pointer at the anatomy through a development-only hook
 * (useSimulatorTestHooks.ts) that converts surgical-field points to page coordinates.
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

type Point = [number, number, number];
const ANCHORS = (
  JSON.parse(
    readFileSync(
      new URL('../src/features/simulator/appendectomyAnchors.json', import.meta.url),
      'utf8',
    ),
  ) as { anchors: Record<string, Point> }
).anchors;

// Each test signs in and loads the anatomy model first, and on a machine without a GPU
// the operating room falls back to software WebGL, which is slow.
test.describe.configure({ timeout: 120_000 });

/** Tool hotkeys, as shown on the instrument tray. */
const KEY = {
  scalpel: '1',
  forceps: '2',
  retractor: '3',
  clamp: '4',
  scissors: '5',
  ligature: '6',
  suture: '7',
} as const;

test.beforeEach(async ({ page }) => {
  // Fresh mock data for every test (same reset as journey.spec.ts).
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('pv.e2e')) {
      localStorage.removeItem('pv.mockdb.v1');
      sessionStorage.setItem('pv.e2e', '1');
    }
  });
});

async function signIn(page: Page) {
  await page.goto('/signin');
  await page.getByLabel('Email').fill('learner@example.org');
  await page.getByLabel('Password', { exact: true }).fill('preop-demo-2026');
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function openBriefing(page: Page) {
  await signIn(page);
  await page.goto('/simulator');
  await expect(page.getByRole('dialog', { name: /open\s*appendectomy/i })).toBeVisible({
    timeout: 30_000,
  });
}

async function begin(page: Page) {
  await page.getByRole('button', { name: 'Begin Simulated Procedure' }).click();
  await expect(page.getByRole('group', { name: 'Operate on a structure' })).toBeVisible();
}

function targets(page: Page) {
  return page.getByRole('group', { name: 'Operate on a structure' });
}

async function operate(page: Page, tool: keyof typeof KEY, structure: string | RegExp) {
  // The hotkey listener ignores keys typed into inputs, so take focus off any control first.
  await page.locator('body').press(KEY[tool]);
  await expect(
    page.getByRole('toolbar', { name: 'Surgical instruments' }).getByRole('button', {
      pressed: true,
    }),
  ).toHaveCount(1);
  await targets(page).getByRole('button', { name: structure, exact: true }).click();
}

async function expectStepsDone(page: Page, done: number) {
  await expect(page.getByRole('heading', { name: `Procedure Steps (${done}/8)` })).toBeVisible();
}

test('an assessed keyboard run completes all 8 steps without assists and saves', async ({
  page,
}) => {
  await openBriefing(page);
  await begin(page);

  // Steps 1–2: incise skin, then the four deeper wall layers (one deliberate cut each).
  for (let layer = 1; layer <= 5; layer++) {
    await operate(page, 'scalpel', /^Abdominal wall/);
  }
  await expectStepsDone(page, 2);
  await expect(targets(page).getByRole('button', { name: 'Abdominal wall (open)' })).toBeVisible();

  // Step 3: retract the wound edges.
  await operate(page, 'retractor', 'Wound edges');
  await expectStepsDone(page, 3);

  // Step 4: deliver the appendix tip.
  await operate(page, 'forceps', 'Appendix');
  await expectStepsDone(page, 4);

  // Step 5: clamp, then divide, the mesoappendix.
  await operate(page, 'clamp', 'Mesoappendix');
  await operate(page, 'scissors', 'Mesoappendix');
  await expectStepsDone(page, 5);

  // Step 6: ligate the appendicular artery.
  await operate(page, 'ligature', 'Appendicular artery');
  await expectStepsDone(page, 6);

  // Step 7: tie the base, then excise the specimen.
  await operate(page, 'ligature', 'Appendix');
  await operate(page, 'scissors', 'Appendix');
  await expectStepsDone(page, 7);

  // Step 8: close the wound.
  await operate(page, 'suture', 'Wound edges');
  await expectStepsDone(page, 8);

  await page.getByRole('button', { name: /finish & debrief/i }).click();
  const debrief = page.getByRole('dialog').filter({ has: page.getByTestId('overall-score') });
  await expect(debrief).toBeVisible();
  // The assisted-steps line only appears once an assist was used.
  await expect(debrief.getByText(/Assisted steps:/)).toHaveCount(0);
  // The error list only appears when something went wrong.
  await expect(debrief.getByText(/Errors & Warnings Detected/)).toHaveCount(0);
  const score = Number(await debrief.getByTestId('overall-score').innerText());
  expect(score).toBeGreaterThanOrEqual(70);

  await debrief.getByRole('button', { name: 'Save Training Run' }).click();
  await expect(debrief.getByRole('button', { name: 'Saved to Training History' })).toBeVisible();
});

test('cutting the unligated appendicular artery is flagged and a clamp stops the bleed', async ({
  page,
}) => {
  await openBriefing(page);
  await begin(page);
  const status = page.getByLabel('Simulator status');

  // A deep structure cannot be reached through a closed abdominal wall.
  await operate(page, 'scalpel', 'Appendicular artery');
  await expect(status).not.toContainText('Active haemorrhage');

  // Open all five layers, then cut the artery before it is clamped or tied.
  for (let layer = 1; layer <= 5; layer++) {
    await operate(page, 'scalpel', /^Abdominal wall/);
  }
  await operate(page, 'scalpel', 'Appendicular artery');
  await expect(status).toContainText('Active haemorrhage');
  await expect(page.getByText('Appendicular artery divided before ligation').first()).toBeVisible();

  await operate(page, 'clamp', 'Appendicular artery');
  await expect(status).not.toContainText('Active haemorrhage');
});

test('every assisted step removes its share of the score', async ({ page }) => {
  await openBriefing(page);
  await begin(page);

  for (let done = 1; done <= 8; done++) {
    await page.getByRole('button', { name: /^Assist: .+ \(no credit\)$/ }).click();
    await expectStepsDone(page, done);
  }

  await page.getByRole('button', { name: /finish & debrief/i }).click();
  await expect(page.getByText('Assisted steps: 8 of 8 (no credit)')).toBeVisible();
  await expect(page.getByTestId('overall-score')).toHaveText('0');
});

test('a guided demo shows each step and is neither scored nor saved', async ({ page }) => {
  await openBriefing(page);
  await page.getByRole('radio', { name: /Guided demo/ }).check();
  await begin(page);

  for (let done = 1; done <= 8; done++) {
    await page.getByRole('button', { name: /^Show me: / }).click();
    await expectStepsDone(page, done);
  }

  await page.getByRole('button', { name: /finish & debrief/i }).click();
  await expect(page.getByText(/Guided demo — not scored/)).toBeVisible();
  await expect(page.getByTestId('overall-score')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Save Training Run/ })).toHaveCount(0);
});

test('webcam mode runs hand tracking in a Web Worker and keeps rendering', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', "Uses Chromium's fake camera");
  await context.grantPermissions(['camera']);
  await openBriefing(page);
  await page
    .getByRole('group', { name: 'Input control mode' })
    .getByRole('button', { name: /Webcam/ })
    .click();
  await begin(page);

  // The fake camera shows a test pattern, so the worker answers every frame with "no hand".
  const status = page.getByLabel('Simulator status');
  await expect(status).toContainText(/Hand worker [\d.]+ ms · [\d.]+ Hz · Show hand/, {
    timeout: 60_000,
  });
  const pip = page.getByLabel('Webcam hand tracking preview');
  await expect(pip).toHaveAttribute('data-delegate', /^(CPU|GPU)$/);
  await expect(pip).toHaveAttribute('data-infer-median-ms', /^\d/);

  // Inference must not block the page: the render loop keeps producing frames.
  const fps = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let frames = 0;
        const t0 = performance.now();
        const tick = (now: number) => {
          frames++;
          if (now - t0 < 2000) requestAnimationFrame(tick);
          else resolve((frames * 1000) / (now - t0));
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(fps).toBeGreaterThan(10);
});

// ── Mouse ────────────────────────────────────────────────────────────────────────────

/** The development-only hook from useSimulatorTestHooks.ts, as seen from the page. */
type HookWindow = Window & {
  __pvSimulatorTest?: {
    toScreen(point: Point): { x: number; y: number };
    toolPosition(): Point;
  };
};

async function screenPoint(page: Page, point: Point) {
  await page.waitForFunction(() => Boolean((window as HookWindow).__pvSimulatorTest));
  return page.evaluate((p) => (window as HookWindow).__pvSimulatorTest!.toScreen(p), point);
}

async function toolPosition(page: Page) {
  return page.evaluate(() => (window as HookWindow).__pvSimulatorTest!.toolPosition());
}

/** Keeps the pointer on the field (key presses there reach the hotkey listener). */
async function pressKey(page: Page, key: string) {
  await page.locator('body').press(key);
}

async function clickAt(page: Page, point: Point) {
  const s = await screenPoint(page, point);
  await page.mouse.move(s.x, s.y, { steps: 5 });
  await page.mouse.down();
  await page.mouse.move(s.x + 1, s.y + 1, { steps: 2 });
  await page.mouse.up();
}

/** A drag at hand speed (about 0.6 s), as a trainee would draw the scalpel. */
async function dragAt(page: Page, from: Point, to: Point) {
  const a = await screenPoint(page, from);
  const b = await screenPoint(page, to);
  await page.mouse.move(a.x, a.y, { steps: 5 });
  await page.mouse.down();
  for (let i = 1; i <= 25; i++) {
    await page.mouse.move(a.x + ((b.x - a.x) * i) / 25, a.y + ((b.y - a.y) * i) / 25);
    await page.waitForTimeout(24);
  }
  await page.mouse.up();
}

test('the instrument follows the mouse over the surgical field', async ({ page }) => {
  await openBriefing(page);
  await begin(page);

  for (const point of [
    [-0.03, 0.057, -0.02],
    [0.03, 0.057, 0.02],
  ] as Point[]) {
    const s = await screenPoint(page, point);
    await page.mouse.move(s.x, s.y, { steps: 6 });
    // The tip settles on the skin under the cursor within a few frames.
    await expect
      .poll(async () => {
        const [x, , z] = await toolPosition(page);
        return Math.hypot(x - point[0], z - point[2]);
      })
      .toBeLessThan(0.004);
  }
});

test('a full open appendectomy can be performed with the mouse alone', async ({ page }) => {
  await openBriefing(page);
  await begin(page);
  const log = page.getByRole('complementary', { name: /vitals/i });

  // Steps 1–2: scalpel strokes along the McBurney line until every wall layer is open.
  const along = (t: number): Point => [0.78 * 0.028 * t, 0.057, -0.62 * 0.028 * t];
  await pressKey(page, KEY.scalpel);
  for (let stroke = 0; stroke < 8; stroke++) {
    await dragAt(page, along(-1), along(1));
    if ((await page.getByRole('heading', { name: 'Procedure Steps (2/8)' }).count()) > 0) break;
  }
  await expectStepsDone(page, 2);

  // Step 3: retractor in the wound. Step 4: forceps on the appendix tip.
  await pressKey(page, KEY.retractor);
  await clickAt(page, [0, 0.03, 0]);
  await expectStepsDone(page, 3);
  await pressKey(page, KEY.forceps);
  await clickAt(page, ANCHORS.appendixTip!);
  await expectStepsDone(page, 4);

  // Step 5: clamp, then scissors, on the mesoappendix (behind the wound edge from here).
  await pressKey(page, KEY.clamp);
  await clickAt(page, ANCHORS.mesoappendixClamp!);
  await expect(log.getByText(/clamped across mesoappendix/)).toHaveCount(1); // one click, one clamp
  await pressKey(page, KEY.scissors);
  await clickAt(page, ANCHORS.mesoappendixClamp!);
  await expectStepsDone(page, 5);

  // Step 6: ligate the artery. Step 7: tie the appendix base (not the artery again), excise.
  await pressKey(page, KEY.ligature);
  await clickAt(page, ANCHORS.arteryLigation!);
  await expectStepsDone(page, 6);
  await clickAt(page, ANCHORS.appendixCutPlane!);
  await expect(log.getByText(/ligature secured at appendix base/i)).toBeVisible();
  await pressKey(page, KEY.scissors);
  await clickAt(page, ANCHORS.appendixCutPlane!);
  await expectStepsDone(page, 7);

  // Step 8: suture the wound.
  await pressKey(page, KEY.suture);
  await clickAt(page, [0, 0.03, 0]);
  await expectStepsDone(page, 8);

  await page.getByRole('button', { name: /finish & debrief/i }).click();
  const debrief = page.getByRole('dialog').filter({ has: page.getByTestId('overall-score') });
  await expect(debrief.getByText(/Errors & Warnings Detected/)).toHaveCount(0);
  await expect(debrief.getByText(/Assisted steps:/)).toHaveCount(0);
});
