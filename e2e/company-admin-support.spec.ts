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

const subject = `E2E admin support reply ${Date.now()}`;

test.describe.serial('company and admin support (demo mode)', () => {
  test('company user creates a support ticket', async ({ page }) => {
    await page.goto('/login?redirect=/company/support');
    await enterPreview(page, 'company');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/support');

    await page.getByPlaceholder(/^subject$/i).fill(subject);
    await page.getByPlaceholder(/describe the issue/i).fill('Synthetic support ticket for admin response verification.');
    await page.getByRole('button', { name: /submit support ticket/i }).click();
    await expect(page.getByText(/support ticket submitted/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: new RegExp(subject) })).toBeVisible({ timeout: 10000 });
  });

  test('administrator can reply to the company ticket', async ({ page }) => {
    await page.goto('/login?redirect=/admin/support');
    await enterPreview(page, 'admin');
    await expect(page).toHaveURL(/\/admin\/support/);

    const ticketCard = page.locator('div.rounded-2xl').filter({ hasText: subject }).first();
    await expect(ticketCard).toBeVisible({ timeout: 10000 });
    await ticketCard.getByPlaceholder(/reply to company/i).fill('Administrator response from Playwright.');
    await ticketCard.getByRole('button', { name: /^reply$/i }).click();
    await expect(ticketCard.getByText(/administrator response from playwright/i)).toBeVisible({ timeout: 10000 });
  });

  test('company user sees the administrator response', async ({ page }) => {
    await page.goto('/login?redirect=/company/support');
    await enterPreview(page, 'company');
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/support');

    const search = page.getByPlaceholder(/search reference or subject/i);
    await search.fill(subject);
    const ticketButton = page.getByRole('button', { name: new RegExp(subject) });
    await expect(ticketButton).toBeVisible({ timeout: 10000 });
    await ticketButton.click();
    await expect(page.getByText(/administrator response from playwright/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/OppSift Support/i)).toBeVisible({ timeout: 10000 });
  });
});
