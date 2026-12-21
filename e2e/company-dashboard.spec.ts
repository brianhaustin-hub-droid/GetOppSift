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

async function clickCompanyNav(page: import('@playwright/test').Page, name: string) {
  const menu = page.getByRole('button', { name: /open company navigation/i });
  if (await menu.isVisible()) {
    await menu.click();
  }
  const link = page.getByRole('link', { name, exact: true }).last();
  await expect(link).toBeVisible({ timeout: 5000 });
  await link.click();
}

test.describe.serial('company dashboard (demo mode)', () => {
  test('unauthenticated users cannot open the dashboard or workspace APIs', async ({
    page,
    request,
  }) => {
    await page.goto('/company/dashboard');
    await expect(page).toHaveURL(/login/);
    expect((await request.get('/api/v1/companies/workspace')).status()).toBe(401);
    expect((await request.get('/api/v1/companies/projects')).status()).toBe(401);
    expect((await request.get('/api/v1/companies/invitations')).status()).toBe(401);
  });

  test('dashboard loads supported data and shortcuts navigate to working routes', async ({
    page,
  }) => {
    await openAs(page, 'company', '/company/dashboard');
    await expect(page.getByRole('heading', { name: /company overview/i }).first()).toBeVisible();
    await expect(page.getByText(/active & draft projects/i)).toBeVisible();
    await expect(page.getByText(/total tasks/i)).toBeVisible();
    await expect(page.getByText(/contributor assignments/i)).toBeVisible();
    await expect(page.getByText(/pending qa reviews/i)).toBeVisible();
    await expect(page.getByText(/approved deliverables/i)).toBeVisible();
    await expect(page.getByText(/unread notifications/i)).toBeVisible();
    await expect(page.getByText('Organization Projects')).toBeVisible();
    await expect(page.getByText(/typeScript & api reasoning calibration/i).first()).toBeVisible();

    // Action shortcuts.
    await page.getByRole('link', { name: /discover talent/i }).click();
    await expect(page).toHaveURL(/\/company\/talent$/);

    await openAs(page, 'company', '/company/dashboard');
    await page.getByRole('link', { name: /launch project studio/i }).click();
    await expect(page).toHaveURL(/\/company\/projects\/new$/);

    // Project link opens the project detail page.
    await openAs(page, 'company', '/company/dashboard');
    await page.getByRole('link', { name: /TypeScript & API Reasoning Calibration/i }).first().click();
    await expect(page).toHaveURL(/\/company\/projects\/proj-preview-code-eval$/);

    // Quick workflow links and QA console link.
    await openAs(page, 'company', '/company/dashboard');
    await page.getByRole('link', { name: /review sent invitations/i }).click();
    await expect(page).toHaveURL(/\/company\/invitations$/);

    await openAs(page, 'company', '/company/dashboard');
    await page.getByRole('link', { name: /open notifications/i }).click();
    await expect(page).toHaveURL(/\/company\/notifications$/);

    await openAs(page, 'company', '/company/dashboard');
    await page.getByRole('link', { name: /contact company support/i }).click();
    await expect(page).toHaveURL(/\/company\/support$/);

    await openAs(page, 'company', '/company/dashboard');
    await page.getByRole('main').getByRole('link', { name: /workspace & tasks/i }).click();
    await expect(page).toHaveURL(/\/company\/tasks$/);

    await openAs(page, 'company', '/company/dashboard');
    await page.getByRole('link', { name: /open qa console/i }).click();
    await expect(page).toHaveURL(/\/company\/quality$/);
  });

  test('dashboard shows an error state and supports retry', async ({ page }) => {
    await page.route('**/api/v1/companies/organization', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          error: { code: 'dashboard_unavailable', message: 'Organization lookup failed.' },
        }),
      });
    });
    await openAs(page, 'company', '/company/dashboard');
    await expect(page.getByText('Organization lookup failed.')).toBeVisible({ timeout: 10000 });
    await page.unroute('**/api/v1/companies/organization');
    await page.getByRole('button', { name: /^retry$/i }).click();
    await expect(page.getByText(/active & draft projects/i)).toBeVisible({
      timeout: 10000,
    });
  });

  test('a newly registered company sees empty dashboard states', async ({ page }) => {
    const stamp = Date.now();
    await page.goto('/register/company');
    await page.getByLabel(/organization name/i).fill(`Empty Dashboard Org ${stamp}`);
    await page.getByLabel(/authorized representative full name/i).fill('Empty Org Lead');
    await page
      .getByRole('button', {
        name: /create temporary preview organization & enter onboarding/i,
      })
      .click();
    await expect(page).toHaveURL(/\/company\/onboarding/);
    await expect(page.getByText(/step 1 of 10/i)).toBeVisible();

    await clickCompanyNav(page, 'Overview');
    await expect(page).toHaveURL(/\/company\/dashboard/);
    await expect(page.getByText(/onboarding step 1 of 10/i)).toBeVisible();
    await expect(page.getByText(/no projects created yet/i)).toBeVisible();
    await expect(page.getByText(/no tasks created yet/i)).toBeVisible();
    await expect(page.getByText(/no deliverables pending review right now/i)).toBeVisible();
    await expect(page.getByText(/0 active · 0 draft/i)).toBeVisible();
    await expect(page.getByText(/finish organization onboarding/i)).toBeVisible();
  });
});
