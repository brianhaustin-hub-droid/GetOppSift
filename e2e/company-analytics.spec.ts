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

function metricCard(page: import('@playwright/test').Page, label: string) {
  return page.locator('div.rounded-2xl').filter({ hasText: label }).first();
}

test.describe.serial('company analytics (demo mode)', () => {
  test('unauthenticated and contributor requests are rejected', async ({ page, request }) => {
    await page.goto('/company/analytics');
    await expect(page).toHaveURL(/login/);
    expect((await request.get('/api/v1/companies/analytics')).status()).toBe(401);
    const contributorLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'contributor' },
    });
    const contributorToken = (await contributorLogin.json()).token as string;
    expect(
      (
        await request.get('/api/v1/companies/analytics', {
          headers: { Authorization: `Bearer ${contributorToken}` },
        })
      ).status(),
    ).toBe(403);
  });

  test('loads server-calculated metrics matching the underlying records', async ({
    page,
    request,
  }) => {
    const login = await request.post('/api/v1/auth/preview/login', { data: { role: 'company' } });
    const token = (await login.json()).token as string;
    const apiSummary = await request.get('/api/v1/companies/analytics?period=all', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(apiSummary.status()).toBe(200);
    const summary = (await apiSummary.json()).summary;
    const projects = await request.get('/api/v1/companies/projects', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const projectCount = (await projects.json()).projects.length as number;

    await openAs(page, 'company', '/company/analytics');
    await expect(page.getByRole('heading', { name: /company analytics/i }).first()).toBeVisible();
    await expect(page.getByLabel('Date range')).toHaveValue('current');
    await expect(page.getByText(/billable activity and revenue are not shown/i).first()).toBeVisible();

    // Switch to all recorded time so counts are deterministic regardless of timestamps.
    await page.getByLabel('Date range').selectOption('all');
    await expect
      .poll(async () => (await metricCard(page, 'Total projects').innerText()).match(/\d+/)?.[0])
      .toBe(String(projectCount));
    await expect(metricCard(page, 'Total projects')).toContainText(String(summary.metrics.projectsTotal));
    await expect(metricCard(page, 'Datasets')).toContainText(String(summary.metrics.datasetsTotal));
    await expect(metricCard(page, 'Pending reviews')).toContainText(
      String(summary.metrics.pendingReviews),
    );
    await expect(metricCard(page, 'Approved deliverables')).toContainText(
      String(summary.metrics.approvedDeliverables),
    );
    await expect(page.getByText(/projects by status/i)).toBeVisible();
    await expect(page.getByText(/review outcome distribution/i)).toBeVisible();
    // No fabricated revenue figures.
    await expect(page.getByText(/revenue are not shown/i)).toBeVisible();
    await expect(page.getByText(/total revenue/i)).toHaveCount(0);
  });

  test('date range, project, status and domain filters change the returned data', async ({
    page,
  }) => {
    await openAs(page, 'company', '/company/analytics');
    await expect(page.getByRole('heading', { name: /company analytics/i }).first()).toBeVisible();

    // Custom old date range has no data and shows the honest empty state.
    await page.getByLabel('Date range').selectOption('custom');
    await page.getByLabel('From date').fill('2020-01-01');
    await page.getByLabel('To date').fill('2020-01-02');
    await expect(page.getByText(/no recorded data for this selection/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(metricCard(page, 'Total projects')).toContainText('0');

    // All time restores data.
    await page.getByLabel('Date range').selectOption('all');
    await expect(page.getByText(/no recorded data for this selection/i)).toBeHidden({
      timeout: 10000,
    });
    const allTotal = Number(
      (await metricCard(page, 'Total projects').locator('.font-mono-data').innerText()).trim(),
    );
    expect(allTotal).toBeGreaterThan(0);

    // Project filter narrows the analytics scope to one project.
    await page.getByLabel('Project filter').selectOption('proj-preview-code-eval');
    await expect
      .poll(async () =>
        Number(
          (await metricCard(page, 'Total projects').locator('.font-mono-data').innerText()).trim(),
        ),
      )
      .toBe(1);
    await expect(page.getByText(/in review|under review/i).first()).toBeVisible();

    // Status filter that excludes the selected project returns zero projects.
    await page.getByLabel('Project status filter').selectOption('completed');
    await expect
      .poll(async () =>
        Number(
          (await metricCard(page, 'Total projects').locator('.font-mono-data').innerText()).trim(),
        ),
      )
      .toBe(0);
    await expect(page.getByText(/no recorded data for this selection/i)).toBeVisible();

    // Reset filters and apply a domain filter.
    await page.getByLabel('Project filter').selectOption('');
    await page.getByLabel('Project status filter').selectOption('');
    await page.getByLabel('Domain filter').selectOption('Software Engineering');
    await expect
      .poll(async () =>
        Number(
          (await metricCard(page, 'Total projects').locator('.font-mono-data').innerText()).trim(),
        ),
      )
      .toBeGreaterThan(0);
  });

  test('shows an error state and retries successfully', async ({ page }) => {
    await page.route('**/api/v1/companies/analytics*', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          error: { code: 'analytics_unavailable', message: 'Analytics summary failed.' },
        }),
      });
    });
    await openAs(page, 'company', '/company/analytics');
    await expect(page.getByText('Analytics summary failed.')).toBeVisible({ timeout: 10000 });
    await page.unroute('**/api/v1/companies/analytics*');
    await page.getByRole('button', { name: /^retry$/i }).click();
    await expect(page.getByText(/total projects/i).first()).toBeVisible({ timeout: 10000 });
  });

  test('new organization sees zero metrics and no fabricated data', async ({ page }) => {
    const stamp = Date.now();
    await page.goto('/register/company');
    await page.getByLabel(/organization name/i).fill(`Empty Analytics Org ${stamp}`);
    await page.getByLabel(/authorized representative full name/i).fill('Empty Analytics Lead');
    await page
      .getByRole('button', { name: /create temporary preview organization & enter onboarding/i })
      .click();
    await expect(page).toHaveURL(/\/company\/onboarding/);

    await page.goto('/company/analytics');
    await expect(page.getByRole('heading', { name: /company analytics/i }).first()).toBeVisible();
    await expect(page.getByText(/no recorded data for this selection/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(metricCard(page, 'Total projects')).toContainText('0');
    await expect(page.getByText(/billable activity and revenue are not shown/i).first()).toBeVisible();
  });
});
