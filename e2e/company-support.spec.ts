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

test.describe.serial('company support (demo mode)', () => {
  test('unauthenticated users cannot open company support', async ({ page }) => {
    await page.goto('/company/support');
    await expect(page).toHaveURL(/login/);
  });

  test('company user can create, search, filter and reply to a support ticket', async ({ page }) => {
    await page.goto('/login?redirect=/company/support');
    await enterPreview(page, 'company');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/support');
    await expect(page.getByText(/loading organization settings/i)).toBeHidden({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'Company Support', exact: true })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/total tickets/i)).toBeVisible({ timeout: 10000 });

    const subject = `E2E support ${Date.now()}`;
    await page.getByPlaceholder(/^subject$/i).fill(subject);
    await page.getByPlaceholder(/describe the issue/i).fill('Synthetic support ticket created by Playwright for workflow verification.');
    await page.getByRole('button', { name: /submit support ticket/i }).click();
    await expect(page.getByText(/support ticket submitted/i)).toBeVisible();

    const ticketButton = page.getByRole('button', { name: new RegExp(subject) });
    await expect(ticketButton).toBeVisible();
    await ticketButton.click();

    await page.getByPlaceholder(/reply to support/i).fill('Company follow-up from Playwright.');
    await page.getByRole('button', { name: /^reply$/i }).click();
    await expect(page.getByText(/reply sent/i)).toBeVisible();
    await expect(page.getByText('Company follow-up from Playwright.')).toBeVisible();

    await page.getByPlaceholder(/search reference or subject/i).fill(subject);
    await expect(page.getByRole('button', { name: new RegExp(subject) })).toBeVisible();
  });

  test('administrator can reply to and resolve the company ticket', async ({ page }) => {
    await page.goto('/login?redirect=/admin/support');
    await enterPreview(page, 'admin');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/admin/support');

    const subject = /E2E support/;
    const ticketCard = page.locator('div.rounded-2xl').filter({ hasText: subject }).first();
    await expect(ticketCard).toBeVisible({ timeout: 10000 });

    await ticketCard.getByPlaceholder(/reply to company/i).fill('Administrator response from Playwright.');
    await ticketCard.getByRole('button', { name: /^reply$/i }).click();
    await expect(page.getByText(/support response sent/i)).toBeVisible();

    await ticketCard.getByRole('button', { name: /mark in review/i }).click();
    await expect(page.getByText(/support status updated/i)).toBeVisible();
    await ticketCard.getByRole('button', { name: /mark resolved/i }).click();
    await expect(page.getByText(/support status updated/i)).toBeVisible();
  });

  test('company user sees administrator response and resolved status', async ({ page }) => {
    await page.goto('/login?redirect=/company/support');
    await enterPreview(page, 'company');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/support');

    const subject = /E2E support/;
    const ticketButton = page.getByRole('button', { name: subject }).first();
    await expect(ticketButton).toBeVisible({ timeout: 10000 });
    await ticketButton.click();

    await expect(page.getByText('Administrator response from Playwright.')).toBeVisible();
    await expect(page.getByText(/resolved/i).first()).toBeVisible();
  });
});