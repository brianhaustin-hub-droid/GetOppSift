import { test, expect } from '@playwright/test';

async function enterPreview(
  page: import('@playwright/test').Page,
  role: 'contributor' | 'company' | 'admin',
) {
  const label =
    role === 'contributor'
      ? /enter contributor preview/i
      : role === 'company'
        ? /enter company preview/i
        : /enter administrator preview/i;
  await page.getByRole('button', { name: label }).click();
}

async function openAs(
  page: import('@playwright/test').Page,
  role: 'contributor' | 'company',
  path: string,
) {
  await page.goto(`/login?redirect=${encodeURIComponent(path)}`);
  await enterPreview(page, role);
  await expect.poll(async () => new URL(page.url()).pathname).toBe(path);
}

const alexCard = (page: import('@playwright/test').Page) =>
  page.locator('article').filter({ hasText: 'Alex Morgan (Preview)' }).first();
const nadiaCard = (page: import('@playwright/test').Page) =>
  page.locator('article').filter({ hasText: 'Nadia Benali (Preview)' }).first();

test.describe.serial('company talent discovery and profiles (demo mode)', () => {
  test('talent endpoints reject unauthenticated, wrong-role, and unknown profile access', async ({
    request,
  }) => {
    expect((await request.get('/api/v1/companies/talent')).status()).toBe(401);
    expect((await request.get('/api/v1/companies/talent/dev-preview-contributor')).status()).toBe(401);

    const contributorLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'contributor' },
    });
    const contributorToken = (await contributorLogin.json()).token as string;
    expect(
      (
        await request.get('/api/v1/companies/talent', {
          headers: { Authorization: `Bearer ${contributorToken}` },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.get('/api/v1/companies/talent/dev-preview-contributor', {
          headers: { Authorization: `Bearer ${contributorToken}` },
        })
      ).status(),
    ).toBe(403);

    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    expect(
      (
        await request.get('/api/v1/companies/talent/does-not-exist', {
          headers: { Authorization: `Bearer ${companyToken}` },
        })
      ).status(),
    ).toBe(404);

    // Pagination does not duplicate or lose records.
    const first = await request.get('/api/v1/companies/talent?page=1&pageSize=1', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    const second = await request.get('/api/v1/companies/talent?page=2&pageSize=1', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    const firstBody = await first.json();
    const secondBody = await second.json();
    expect(firstBody.total).toBeGreaterThanOrEqual(2);
    expect(firstBody.candidates).toHaveLength(1);
    expect(secondBody.candidates).toHaveLength(1);
    expect(firstBody.candidates[0].uid).not.toBe(secondBody.candidates[0].uid);
  });

  test('company can search, filter, reset and see empty search results', async ({ page }) => {
    await openAs(page, 'company', '/company/talent');
    await expect(page.getByRole('heading', { name: /talent discovery/i }).first()).toBeVisible();
    await expect(alexCard(page)).toBeVisible({ timeout: 10000 });
    await expect(nadiaCard(page)).toBeVisible();

    const search = page.getByLabel(/search contributors/i);

    // Latest query wins even when typing quickly.
    await search.fill('Alex');
    await search.fill('Nadia');
    await expect(nadiaCard(page)).toBeVisible({ timeout: 10000 });
    await expect(alexCard(page)).toHaveCount(0);

    await page.getByRole('button', { name: /reset filters/i }).first().click();
    await expect(alexCard(page)).toBeVisible({ timeout: 10000 });
    await expect(nadiaCard(page)).toBeVisible();

    // Skill filter.
    await page.getByLabel(/filter by skill/i).selectOption('Side-by-Side Comparison');
    await expect(alexCard(page)).toBeVisible({ timeout: 10000 });
    await expect(nadiaCard(page)).toHaveCount(0);

    // Combined filters that match no contributor show the empty state.
    await page.getByLabel(/filter by domain/i).selectOption('Linguistics & Localization');
    await expect(page.getByText(/no matching contributors found/i)).toBeVisible({
      timeout: 10000,
    });

    // Reset restores the full list.
    await page.getByRole('button', { name: /reset filters/i }).first().click();
    await expect(alexCard(page)).toBeVisible({ timeout: 10000 });
    await expect(nadiaCard(page)).toBeVisible();

    // Domain filter alone finds the linguist profile.
    await page.getByLabel(/filter by domain/i).selectOption('Linguistics & Localization');
    await expect(nadiaCard(page)).toBeVisible({ timeout: 10000 });
    await expect(alexCard(page)).toHaveCount(0);

    // Availability filter only offers values present in the data set.
    await page.getByRole('button', { name: /reset filters/i }).first().click();
    await page.getByLabel(/filter by availability/i).selectOption('available_now');
    await expect(alexCard(page)).toBeVisible({ timeout: 10000 });
    await expect(nadiaCard(page)).toBeVisible();

    // Empty search result text.
    await page.getByRole('button', { name: /reset filters/i }).first().click();
    await search.fill('zzzz-no-such-contributor');
    await expect(page.getByText(/no matching contributors found/i)).toBeVisible({
      timeout: 10000,
    });
  });

  test('company opens a contributor profile and invalid profiles show not-found', async ({
    page,
  }) => {
    await openAs(page, 'company', '/company/talent');
    await expect(alexCard(page)).toBeVisible({ timeout: 10000 });
    await alexCard(page).getByRole('link', { name: /view profile/i }).click();
    await expect(page).toHaveURL(/\/company\/talent\/dev-preview-contributor$/);

    await expect(page.getByRole('heading', { name: /alex morgan \(preview\)/i }).first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText(/available now/i).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /skills & expertise/i })).toBeVisible();
    await expect(page.getByText('TypeScript').first()).toBeVisible();
    await expect(page.getByText(/self-declared technical skill/i).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /relevant experience/i })).toBeVisible();
    await expect(page.getByText(/senior backend engineer/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /portfolio case studies/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /verification & engagement/i })).toBeVisible();
    await expect(
      page.getByRole('link', { name: /inspect full public portfolio/i }),
    ).toHaveAttribute('href', '/talent/alex-morgan-preview');

    // Private or internal fields are not present in the company-facing profile.
    const bodyText = await page.locator('body').innerText();
    expect(bodyText.toLowerCase()).not.toContain('payout');
    expect(bodyText.toLowerCase()).not.toContain('bank account');
    expect(bodyText.toLowerCase()).not.toContain('private assessment');

    // Invalid contributor shows a not-found state.
    await openAs(page, 'company', '/company/talent/not-a-real-contributor');
    await expect(page.getByText(/contributor unavailable/i)).toBeVisible({ timeout: 10000 });
  });

  test('contributors cannot access company talent discovery pages', async ({ page }) => {
    await page.goto('/login?redirect=/company/talent');
    await enterPreview(page, 'contributor');
    await expect(page).toHaveURL(/login/);
  });
});
