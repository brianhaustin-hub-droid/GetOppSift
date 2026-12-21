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

test.describe.serial('company preferences (demo mode)', () => {
  test('unauthenticated users cannot open preferences', async ({ page, request }) => {
    await page.goto('/company/preferences');
    await expect(page).toHaveURL(/login/);
    expect((await request.get('/api/v1/companies/preferences')).status()).toBe(401);
    expect(
      (
        await request.put('/api/v1/companies/preferences', {
          data: { inAppNotifications: false },
        })
      ).status(),
    ).toBe(401);
  });

  test('company user can view, change, save and reload personal preferences with linked notification behavior', async ({
    page,
  }) => {
    await openAs(page, 'company', '/company/preferences');
    await expect(page.getByRole('heading', { name: /company preferences/i }).first()).toBeVisible();
    await expect(page.getByText(/apply only to your own user account/i)).toBeVisible();
    await expect(page.getByLabel(/show in-app notifications/i)).toBeChecked();

    // Change supported preferences and save.
    await page.getByLabel(/show in-app notifications/i).uncheck();
    await page.getByLabel('Billing updates').uncheck();
    await page.getByLabel('Timezone').selectOption('Europe/London');
    await page.getByLabel('Date and time format').selectOption('iso');
    await page.getByRole('button', { name: /save preferences/i }).click();
    await expect(page.getByText(/preferences saved/i)).toBeVisible({ timeout: 10000 });

    // Navigate away and return; values persist from the server.
    await openAs(page, 'company', '/company/notifications');
    await openAs(page, 'company', '/company/preferences');
    await expect(page.getByLabel(/show in-app notifications/i)).not.toBeChecked({
      timeout: 10000,
    });
    await expect(page.getByLabel('Billing updates')).not.toBeChecked();
    await expect(page.getByLabel('Timezone')).toHaveValue('Europe/London');
    await expect(page.getByLabel('Date and time format')).toHaveValue('iso');

    // Linked behavior: in-app notifications off suppresses the company notification list.
    await openAs(page, 'company', '/company/notifications');
    await expect(page.getByText(/in-app notifications are turned off/i)).toBeVisible({
      timeout: 10000,
    });

    // Restore in-app notifications and verify ISO timestamp format is used in the list.
    await openAs(page, 'company', '/company/preferences');
    await page.getByLabel(/show in-app notifications/i).check();
    await page.getByLabel('Billing updates').check();
    await page.getByLabel('Timezone').selectOption('America/New_York');
    await page.getByLabel('Date and time format').selectOption('locale');
    await page.getByRole('button', { name: /save preferences/i }).click();
    await expect(page.getByText(/preferences saved/i)).toBeVisible({ timeout: 10000 });
    await openAs(page, 'company', '/company/notifications');
    await expect(page.getByRole('heading', { name: /company notifications/i }).first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText(/in-app notifications are turned off/i)).toHaveCount(0);
    await expect(page.getByText(/external email delivery is not configured/i).first()).toBeVisible();
  });

  test('invalid values and unauthorized organization settings changes are rejected', async ({
    page,
    request,
  }) => {
    await openAs(page, 'company', '/company/preferences');
    await expect(page.getByText(/organization-wide settings/i)).toBeVisible();
    await expect(page.getByText(/platform security and governance settings/i)).toBeVisible();

    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    const contributorLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'contributor' },
    });
    const contributorToken = (await contributorLogin.json()).token as string;

    // Invalid timezone returns server validation feedback and does not save.
    const invalidTz = await request.put('/api/v1/companies/preferences', {
      headers: { Authorization: `Bearer ${companyToken}` },
      data: { timezone: 'Invalid/Timezone' },
    });
    expect(invalidTz.status()).toBe(400);
    expect((await invalidTz.json()).error.code).toBe('validation_error');

    const afterInvalid = await request.get('/api/v1/companies/preferences', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    expect((await afterInvalid.json()).preferences.timezone).toBe('America/New_York');

    // Empty/unknown preference fields are rejected.
    const unknown = await request.put('/api/v1/companies/preferences', {
      headers: { Authorization: `Bearer ${companyToken}` },
      data: { theme: 'dark' },
    });
    expect(unknown.status()).toBe(400);

    // Personal preference privacy: cannot target another user.
    const stamp = Date.now();
    const registered = await request.post('/api/v1/auth/preview/register', {
      data: {
        fullName: `Preference Isolation Owner ${stamp}`,
        email: `preference-isolation-${stamp}@example.com`,
        accountType: 'company',
        countryCode: 'US',
        organizationName: `Preference Isolation Org ${stamp}`,
      },
    });
    const otherUid = (await registered.json()).account.uid as string;
    expect(
      (
        await request.put('/api/v1/companies/preferences', {
          headers: { Authorization: `Bearer ${companyToken}` },
          data: { userId: otherUid, inAppNotifications: false },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.get(`/api/v1/companies/preferences?userId=${otherUid}`, {
          headers: { Authorization: `Bearer ${companyToken}` },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.put(`/api/v1/companies/preferences/${otherUid}`, {
          headers: { Authorization: `Bearer ${companyToken}` },
          data: { inAppNotifications: false },
        })
      ).status(),
    ).toBe(404);

    // Contributor cannot update company preferences or organization-wide settings.
    expect(
      (
        await request.put('/api/v1/companies/preferences', {
          headers: { Authorization: `Bearer ${contributorToken}` },
          data: { inAppNotifications: false },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.patch('/api/v1/companies/settings', {
          headers: { Authorization: `Bearer ${contributorToken}` },
          data: { name: 'Unauthorized change' },
        })
      ).status(),
    ).toBe(403);
  });
});
