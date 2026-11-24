/**
 * End-to-end study journey (Test Plan §13.2 "End-to-end"; Feasibility gate E) and
 * responsive layout checks (TC-22). Runs against the dev server with the mock API.
 */
import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page) {
  await page.goto('/signin');
  await page.getByLabel('Email').fill('learner@example.org');
  await page.getByLabel('Password', { exact: true }).fill('preop-demo-2026');
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test.beforeEach(async ({ page }) => {
  // Fresh mock data for every test.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('pv.e2e')) {
      localStorage.removeItem('pv.mockdb.v1');
      sessionStorage.setItem('pv.e2e', '1');
    }
  });
});

test('study an organ end to end: explorer → profile → preset → tour → reviewed → note', async ({
  page,
}) => {
  await signIn(page);

  // Choose the liver from search; the workspace shows the same structure everywhere (TC-06).
  await page.getByRole('combobox', { name: /search anatomy/i }).fill('liver');
  await expect(page.getByRole('option').first()).toContainText('Liver');
  await page.getByRole('option').first().click();
  await expect(page).toHaveURL(/\/explorer\?structure=liver/);
  await expect(page.getByRole('status', { name: /workspace status/i })).toContainText(
    /Ready.*Liver/,
    { timeout: 30_000 },
  );

  // Study this organ → overview with 13 sections (TC-14).
  await page.getByRole('link', { name: /study this organ/i }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Liver' })).toBeVisible();

  // 3D organ viewer: apply and revert the Portal triad preset (TC-16).
  await page.getByRole('link', { name: /open 3d viewer/i }).click();
  // Presets stay disabled (with a reason) until the model is ready.
  const portalTriad = page.getByRole('button', { name: 'Porta hepatis region' });
  await expect(portalTriad).not.toHaveAttribute('aria-disabled', 'true', { timeout: 30_000 });
  await portalTriad.click();
  await expect(page.getByText(/Preset: Porta hepatis region/)).toBeVisible();
  await page.getByRole('button', { name: /revert preset/i }).click();
  await expect(page.getByText(/Preset: Porta hepatis region/)).toBeHidden();

  // Guided tour: next, previous, exit — unscored (TC-17).
  await page.getByRole('button', { name: /start guided tour/i }).click();
  await expect(page.getByText(/Guided tour · Step 1 of 8/)).toBeVisible();
  await page.getByRole('button', { name: /^next$/i }).click();
  await page.getByRole('button', { name: /^next$/i }).click();
  await page.getByRole('button', { name: /^previous$/i }).click();
  await expect(page.getByText(/Step 2 of 8/)).toBeVisible();
  await page.getByRole('button', { name: /exit tour/i }).click();
  await expect(page.getByRole('region', { name: /guided tour/i })).toBeHidden();
  await expect(page.getByText(/score/i)).toHaveCount(0);

  // Study guide: mark a section reviewed (TC-18) and save a private note.
  await page.getByRole('button', { name: /open study guide/i }).click();
  await expect(page.getByText(/8 of 13 reviewed/)).toBeVisible();
  await page.getByRole('checkbox', { name: /mark section as reviewed/i }).check();
  await expect(page.getByText(/9 of 13 reviewed/)).toBeVisible();
  const note = page.getByRole('textbox', { name: /private study note for liver/i });
  await note.fill('Revise the hepatocystic triangle.');
  await page.getByRole('button', { name: /save note/i }).click();
  await expect(page.getByText('Note saved.')).toBeVisible();

  // Progress persists across a reload (AC-10).
  await page.reload();
  await expect(page.getByText(/9 of 13 reviewed/)).toBeVisible();
});

for (const width of [1440, 1024, 375]) {
  test(`no horizontal scrolling at ${width}px (TC-22)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page);
    const profilesResp = await page.request.get('/api/v1/study-profiles/?structure=liver');
    const profilesJson = (await profilesResp.json()) as { results?: Array<{ id: string }> };
    const liverProfileId = profilesJson.results?.[0]?.id ?? 'prof-liver';
    for (const path of [
      '/dashboard',
      '/explorer?structure=liver',
      `/study/${liverProfileId}`,
      `/explorer?view=guide&profile=${liverProfileId}&structure=liver`,
      '/library?q=hepatic',
      '/learn',
      '/bookmarks',
      '/settings',
    ]) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${path} overflows at ${width}px`).toBeLessThanOrEqual(0);
    }
  });
}
