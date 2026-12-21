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

test.describe.serial('company organization settings (demo mode)', () => {
  test.beforeAll(async ({ request }) => {
    await request.post('/api/v1/auth/preview/reset');
  });

  test('unauthenticated users cannot open organization settings', async ({ page }) => {
    await page.goto('/company/settings');
    await expect(page).toHaveURL(/login/);
  });

  test('contributor cannot open organization settings', async ({ page }) => {
    await page.goto('/login?redirect=/company/settings');
    await enterPreview(page, 'contributor');
    await expect(page).toHaveURL(/login/);
  });

  test('company admin can load, edit and persist organization settings', async ({ page }) => {
    await page.goto('/login?redirect=/company/settings');
    await enterPreview(page, 'company');
    await expect(page).toHaveURL(/\/company\/settings/);

    await expect(page.getByText(/organization configuration/i)).toBeVisible();

    const updatedName = `Horizon E2E ${Date.now()} (Preview)`;
    await page.getByLabel(/company name/i).fill(updatedName);
    await page.getByLabel(/website/i).fill('https://horizon-e2e.example');

    await page.getByRole('button', { name: /save organization settings/i }).click();
    await expect(page.getByText(/organization settings saved/i)).toBeVisible();

    await page.goto('/login?redirect=/company/dashboard');
    await enterPreview(page, 'company');
    await page.goto('/login?redirect=/company/settings');
    await enterPreview(page, 'company');

    await expect(page.getByLabel(/company name/i)).toHaveValue(updatedName);
    await expect(page.getByLabel(/website/i)).toHaveValue('https://horizon-e2e.example');
  });

  test('company admin can view members and manage team invitations', async ({ page }) => {
    await page.goto('/login?redirect=/company/organization');
    await enterPreview(page, 'company');
    await expect(page).toHaveURL(/\/company\/organization/);
    await expect(page.getByText(/loading organization settings/i)).toBeHidden({ timeout: 10000 });

    await expect(page.getByText('Claire Bennett (Preview)', { exact: true })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Marcus Reid (Preview QA Lead)', { exact: true })).toBeVisible({ timeout: 10000 });

    const inviteEmail = `invite-${Date.now()}@example.com`;
    await page.getByLabel(/invite teammate email/i).fill(inviteEmail);
    await page.getByRole('button', { name: /send team invite/i }).click();

    const invitationRow = page.locator('div.py-3').filter({ hasText: inviteEmail }).first();
    await expect(page.getByText(inviteEmail, { exact: true })).toBeVisible();
    await expect(invitationRow.getByText(/pending/i)).toBeVisible();

    await page.getByLabel(/invite teammate email/i).fill(inviteEmail);
    await page.getByRole('button', { name: /send team invite/i }).click();
    await expect(page.getByText(/unable to send team invite/i)).toBeVisible();

    await invitationRow.getByRole('button', { name: /revoke/i }).click();
    await expect(page.getByText(/invitation revoked/i)).toBeVisible();
    await expect(invitationRow.getByText(/revoked/i)).toBeVisible();
  });

  test('company admin can change a member role and suspend them', async ({ page }) => {
    await page.goto('/login?redirect=/company/organization');
    await enterPreview(page, 'company');
    await expect(page).toHaveURL(/\/company\/organization/);

    const memberRow = page.locator('div.py-3').filter({ hasText: 'Marcus Reid (Preview QA Lead)' }).first();
    const roleSelect = memberRow.locator('select');

    await roleSelect.selectOption('admin');
    await expect(page.getByText(/team member updated/i).first()).toBeVisible();
    await expect(roleSelect).toHaveValue('admin');

    await memberRow.getByRole('button', { name: /suspend/i }).click();
    await expect(page.getByText(/team member updated/i).first()).toBeVisible();
    await expect(memberRow.getByRole('button', { name: /reactivate/i })).toBeVisible();

    await memberRow.getByRole('button', { name: /reactivate/i }).click();
    await expect(page.getByText(/team member updated/i).first()).toBeVisible();
    await expect(memberRow.getByRole('button', { name: /suspend/i })).toBeVisible();
  });
});
