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

test.describe.serial('company billing (demo mode)', () => {
  test('unauthenticated users cannot open company billing', async ({ page }) => {
    await page.goto('/company/billing');
    await expect(page).toHaveURL(/login/);
  });

  test('company user can view billing overview and unconfigured payment state', async ({ page }) => {
    await page.goto('/login?redirect=/company/billing');
    await enterPreview(page, 'company');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/billing');
    await expect(page.getByText(/loading billing overview/i)).toBeHidden({ timeout: 10000 });
    await expect(page.getByText(/planned project budget caps/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/payment processing/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/not configured/i).first()).toBeVisible({ timeout: 10000 });
  });

  test('company user can edit and persist billing contact settings', async ({ page }) => {
    await page.goto('/login?redirect=/company/billing/settings');
    await enterPreview(page, 'company');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/billing/settings');
    await expect(page.getByText(/loading billing overview/i)).toBeHidden({ timeout: 10000 });

    const email = `billing-${Date.now()}@example.com`;
    await page.getByLabel(/billing contact email/i).fill(email);
    await page.getByRole('button', { name: /save billing settings/i }).click();
    await expect(page.getByText(/billing settings saved/i)).toBeVisible({ timeout: 10000 });

    await page.goto('/login?redirect=/company/billing');
    await enterPreview(page, 'company');
    await expect(page.getByText(email)).toBeVisible({ timeout: 10000 });
  });

  test('invoices tab shows honest empty state', async ({ page }) => {
    await page.goto('/login?redirect=/company/billing/invoices');
    await enterPreview(page, 'company');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/billing/invoices');
    await expect(page.getByText(/loading billing overview/i)).toBeHidden({ timeout: 10000 });
    await expect(page.getByText(/no invoices generated yet/i)).toBeVisible({ timeout: 10000 });
  });

  test('transactions tab shows honest empty state', async ({ page }) => {
    await page.goto('/login?redirect=/company/billing/transactions');
    await enterPreview(page, 'company');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/billing/transactions');
    await expect(page.getByText(/loading billing overview/i)).toBeHidden({ timeout: 10000 });
    await expect(page.getByText(/no payment records found/i)).toBeVisible({ timeout: 10000 });
  });
});