/**
 * End-to-end checks for the Open Appendectomy simulator (SRS v2.1 SIM-001…SIM-006).
 *
 * The runs use the keyboard path: tool hotkeys 1–8 plus the "Operate on a structure"
 * buttons. That path goes through the same procedure rules as a webcam or mouse cut,
 * and it does not need a camera or a GPU, so it runs headless in CI.
 */
import { expect, test, type Page } from '@playwright/test';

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
