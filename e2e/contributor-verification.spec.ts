import { test, expect, type Page } from '@playwright/test';

async function enterContributorPreview(page: Page) {
  await page.goto('/login');
  const button = page.getByRole('button', { name: /enter contributor preview/i });
  if (await button.count()) {
    await button.first().click();
  }
  await page.waitForURL(/\/contributor\//, { timeout: 15000 });
}

test.describe('Contributor Verification Centre (first-party identity flow)', () => {
  test('opens the first-party identity workflow, data centre and separate LinkedIn review', async ({ page }) => {
    test.setTimeout(90_000);
    await enterContributorPreview(page);

    await page.goto('/contributor/verification');
    await expect(page.getByRole('heading', { name: 'Verification Centre', exact: true })).toBeVisible();
    await expect(page.getByText(/OppSift first-party identity verification/i).first()).toBeVisible();
    await expect(page.getByText(/authorized external verification partner/i)).toHaveCount(0);
    await expect(page.getByText(/authorized verification partner/i)).toHaveCount(0);
    await expect(page.getByText(/secure partner session/i)).toHaveCount(0);
    await expect(page.getByText(/Verification partner:/i)).toHaveCount(0);
    await expect(page.getByText(/does not use browser local storage or session storage/i).first()).toBeVisible();

    // Identity Verification card opens the real first-party route.
    await page.getByRole('link', { name: /open identity verification/i }).first().click();
    await expect(page).toHaveURL(/\/contributor\/verification\/identity$/);
    await expect(
      page.getByRole('heading', { name: /OppSift Global Identity Verification/i }),
    ).toBeVisible();

    // Start a first-party case with consent.
    await page.getByRole('checkbox').first().check();
    await page.getByRole('button', { name: /start identity verification/i }).click();
    await expect(page.getByText(/verification case created/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Document Photo Capture/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /open document camera/i })).toBeVisible();
    await expect(page.getByText(/never written to browser local storage or session storage/i)).toBeVisible();

    // Re-running create resumes the existing case instead of duplicating it.
    const resumeButton = page.getByRole('button', { name: /update case details \(resume\)/i });
    if (await resumeButton.count()) {
      await resumeButton.click();
      await expect(page.getByText(/Existing verification case resumed/i)).toBeVisible();
    }

    // Submit manual information review.
    await page.getByLabel('Given Names').fill('Synthetic');
    await page.getByLabel('Surname / Family Name').fill('Contributor');
    await page.getByLabel('Document Number').fill('P1234567');
    await page.getByRole('button', { name: /submit information for review/i }).click();
    await expect(page.getByText(/information submitted for review/i)).toBeVisible();

    // Identity Data Centre navigation and privacy controls.
    await page.getByRole('link', { name: /open identity data centre/i }).first().click();
    await expect(page).toHaveURL(/\/contributor\/privacy\/identity/);
    await expect(page.getByRole('heading', { name: /Identity Data Centre/i }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /Data Categories Held/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Retention Status/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Consent Records/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Immediate Identity-Data Deletion/i })).toBeVisible();

    // Delete identity data with the real adapter call; account stays active.
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /delete my id data now/i }).click();
    await expect(page.getByText(/identity data deleted/i)).toBeVisible();
    await expect(page.getByText(/Receipt:/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Deletion Receipt and History/i })).toBeVisible();
    await expect(page.getByText(/IDDEL-/i).first()).toBeVisible();

    // LinkedIn verification is a separate professional-background review.
    await page.goto('/contributor/verification');
    await page.getByRole('link', { name: /manage linkedin verification/i }).click();
    await expect(page).toHaveURL(/\/contributor\/verification\/linkedin$/);
    await expect(page.getByText(/not used for login or automated scraping/i)).toBeVisible();
    await expect(page.getByText(/never changes your government identity verification status/i)).toBeVisible();
    await page
      .getByPlaceholder('https://www.linkedin.com/in/your-profile')
      .fill('https://www.linkedin.com/in/synthetic-contributor');
    const boxes = page.getByRole('checkbox');
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await page.getByRole('button', { name: /submit linkedin url for review/i }).click();
    await expect(page.getByText(/pending review/i).first()).toBeVisible();
  });
});
