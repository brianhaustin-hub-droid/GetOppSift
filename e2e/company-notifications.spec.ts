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
  role: 'contributor' | 'company' | 'admin',
  path: string,
) {
  await page.goto(`/login?redirect=${encodeURIComponent(path)}`);
  await enterPreview(page, role);
  await expect.poll(async () => new URL(page.url()).pathname).toBe(path);
}

test.describe.serial('company notifications (demo mode)', () => {
  test('unauthenticated users cannot open notifications', async ({ page, request }) => {
    await page.goto('/company/notifications');
    await expect(page).toHaveURL(/login/);
    expect((await request.get('/api/v1/companies/notifications')).status()).toBe(401);
    expect((await request.post('/api/v1/companies/notifications/read-all')).status()).toBe(401);
  });

  test('support reply event creates a notification that can be opened, marked read and marked all read', async ({
    page,
    request,
  }) => {
    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    const adminLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'admin' },
    });
    const adminToken = (await adminLogin.json()).token as string;

    const subject = `Notification Event ${Date.now()}`;
    const ticketRes = await request.post('/api/v1/companies/support', {
      headers: { Authorization: `Bearer ${companyToken}` },
      data: {
        subject,
        category: 'general',
        description: 'Synthetic support ticket used to trigger a notification event.',
      },
    });
    expect(ticketRes.status()).toBe(201);
    const ticketId = (await ticketRes.json()).ticket.id as string;
    const replyRes = await request.post(`/api/v1/admin/support-tickets/${ticketId}/replies`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { body: 'Synthetic admin reply for notification test.' },
    });
    expect(replyRes.status()).toBe(201);

    await openAs(page, 'company', '/company/notifications');
    await expect(page.getByRole('heading', { name: /company notifications/i }).first()).toBeVisible();
    await expect(
      page.getByText(/external email delivery is not configured/i).first(),
    ).toBeVisible();
    await expect(page.getByText('Support reply received').first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText('Unread').first()).toBeVisible();

    // Mark one notification read and verify unread count changes and survives reload.
    const unreadBefore = Number(
      await page
        .locator('div')
        .filter({ hasText: /^Unread:/ })
        .first()
        .locator('span')
        .first()
        .innerText(),
    );
    const supportCard = page
      .locator('div.rounded-2xl')
      .filter({ hasText: 'Support reply received' })
      .first();
    await supportCard.getByRole('button', { name: /mark as read/i }).click();
    await expect
      .poll(async () =>
        Number(
          await page
            .locator('div')
            .filter({ hasText: /^Unread:/ })
            .first()
            .locator('span')
            .first()
            .innerText(),
        ),
      )
      .toBe(unreadBefore - 1);
    await openAs(page, 'company', '/company/notifications');
    const supportCardAfter = page
      .locator('div.rounded-2xl')
      .filter({ hasText: 'Support reply received' })
      .first();
    await expect(supportCardAfter).toBeVisible({ timeout: 10000 });
    await expect(supportCardAfter.getByRole('button', { name: /mark as read/i })).toHaveCount(0);

    // Opening a notification navigates to its related record.
    const openButton = supportCardAfter.getByRole('button', { name: /open notification/i });
    await openButton.click();
    await expect(page).toHaveURL(/\/company\/support$/);
    await expect(page.getByRole('heading', { name: /company support/i }).first()).toBeVisible();
    await expect(page.getByText(subject).first()).toBeVisible({ timeout: 10000 });

    // Back to notifications, unread filter and mark-all-read.
    await openAs(page, 'company', '/company/notifications');
    await page.getByRole('button', { name: /unread only/i }).click();
    await expect(
      page.locator('div.rounded-2xl').filter({ hasText: 'Support reply received' }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: /^all notifications$/i }).click();
    const markAll = page.getByRole('button', { name: /mark all read/i });
    if (await markAll.isVisible()) {
      await markAll.click();
      await expect(page.getByText(/all notifications marked read/i)).toBeVisible({
        timeout: 10000,
      });
    }
    await expect
      .poll(async () =>
        Number(
          await page
            .locator('div')
            .filter({ hasText: /^Unread:/ })
            .first()
            .locator('span')
            .first()
            .innerText(),
        ),
      )
      .toBe(0);
    await page.getByRole('button', { name: /unread only/i }).click();
    await expect(page.getByText(/no unread notifications/i)).toBeVisible({ timeout: 10000 });
  });

  test('notification history paginates and duplicates are not created on retry', async ({
    page,
    request,
  }) => {
    const login = await request.post('/api/v1/auth/preview/login', { data: { role: 'company' } });
    const token = (await login.json()).token as string;

    // Generate more than one page of notifications via unique team invitations.
    const stamp = Date.now();
    for (let i = 0; i < 12; i += 1) {
      const res = await request.post('/api/v1/companies/team/invitations', {
        headers: { Authorization: `Bearer ${token}` },
        data: { email: `pagination-${stamp}-${i}@example.com`, role: 'viewer' },
      });
      expect(res.status()).toBe(201);
    }

    await openAs(page, 'company', '/company/notifications');
    await expect(page.getByText(/page 1 of/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /^next$/i }).click();
    await expect(page.getByText(/page 2 of/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /^previous$/i }).click();
    await expect(page.getByText(/page 1 of/i)).toBeVisible({ timeout: 10000 });

    // Retrying the same read request does not duplicate records or change totals.
    const listBefore = await request.get('/api/v1/companies/notifications?pageSize=50', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const totalBefore = (await listBefore.json()).total as number;
    const first = (await listBefore.json()).notifications[0] as { id: string };
    await request.post(`/api/v1/companies/notifications/${first.id}/read`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    await request.post(`/api/v1/companies/notifications/${first.id}/read`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const listAfter = await request.get('/api/v1/companies/notifications?pageSize=50', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect((await listAfter.json()).total).toBe(totalBefore);
  });

  test('notification ownership rejects cross-organization access and a new organization has an honest state', async ({
    request,
  }) => {
    const stamp = Date.now();
    const registered = await request.post('/api/v1/auth/preview/register', {
      data: {
        fullName: `Notification Isolation Owner ${stamp}`,
        email: `notification-isolation-${stamp}@example.com`,
        accountType: 'company',
        countryCode: 'US',
        organizationName: `Notification Isolation Org ${stamp}`,
      },
    });
    expect(registered.status()).toBe(201);
    const otherToken = (await registered.json()).token as string;

    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    const companyNotifs = await request.get('/api/v1/companies/notifications?pageSize=50', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    const otherNotifId = (await companyNotifs.json()).notifications[0].id as string;
    expect(
      (
        await request.post(`/api/v1/companies/notifications/${otherNotifId}/read`, {
          headers: { Authorization: `Bearer ${otherToken}` },
        })
      ).status(),
    ).toBe(404);

    // New organization has its onboarding notification and can mark it read.
    const own = await request.get('/api/v1/companies/notifications', {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    const ownData = await own.json();
    expect(ownData.total).toBeGreaterThan(0);
    expect(ownData.notifications.some((n: { id: string }) => n.id === otherNotifId)).toBe(false);
  });
});
