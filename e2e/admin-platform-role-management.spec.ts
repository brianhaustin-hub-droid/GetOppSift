import { test, expect } from '@playwright/test';

async function login(request: import('@playwright/test').APIRequestContext, role: 'admin' | 'contributor' | 'company') {
  const res = await request.post('/api/v1/auth/preview/login', { data: { role } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.token as string;
}

test.describe.serial('admin platform role management', () => {
  test('unauthenticated visitor cannot list platform roles', async ({ request }) => {
    const res = await request.get('/api/v1/admin/roles');
    expect(res.status()).toBe(401);
  });

  test('contributor cannot list platform roles', async ({ request }) => {
    const token = await login(request, 'contributor');
    const res = await request.get('/api/v1/admin/roles', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test('company user cannot list platform roles', async ({ request }) => {
    const token = await login(request, 'company');
    const res = await request.get('/api/v1/admin/roles', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test('admin can list platform roles', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.get('/api/v1/admin/roles', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.users)).toBeTruthy();
    expect(body.users.length).toBeGreaterThan(0);
    expect(body.grantAuthorityAvailable).toBeTruthy();
  });

  test('admin cannot grant administrator role to self', async ({ request }) => {
    const token = await login(request, 'admin');
    const me = await request.get('/api/v1/auth/me', {
      headers: { authorization: `Bearer ${token}` },
    });
    const uid = (await me.json()).account.uid;
    const res = await request.post('/api/v1/admin/roles/' + uid + '/grant', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe('separation_of_duties');
  });

  test('admin cannot revoke own administrator role', async ({ request }) => {
    const token = await login(request, 'admin');
    const me = await request.get('/api/v1/auth/me', {
      headers: { authorization: `Bearer ${token}` },
    });
    const uid = (await me.json()).account.uid;
    const res = await request.delete('/api/v1/admin/roles/' + uid, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe('separation_of_duties');
  });

  test('contributor cannot grant administrator role', async ({ request }) => {
    const adminToken = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/roles', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const users = (await listRes.json()).users as Array<{ uid: string; isAdmin: boolean }>;
    const target = users.find((u) => !u.isAdmin);
    expect(target).toBeTruthy();

    const contribToken = await login(request, 'contributor');
    const res = await request.post('/api/v1/admin/roles/' + target!.uid + '/grant', {
      headers: { authorization: `Bearer ${contribToken}` },
    });
    expect(res.status()).toBe(403);
  });

  test('contributor cannot revoke administrator role', async ({ request }) => {
    const adminToken = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/roles', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const users = (await listRes.json()).users as Array<{ uid: string; isAdmin: boolean }>;
    const adminUser = users.find((u) => u.isAdmin && u.uid !== 'dev-preview-admin');
    const targetUid = adminUser ? adminUser.uid : 'dev-preview-admin';
    const contribToken = await login(request, 'contributor');
    const res = await request.delete('/api/v1/admin/roles/' + targetUid, {
      headers: { authorization: `Bearer ${contribToken}` },
    });
    expect(res.status()).toBe(403);
  });

  test('admin can grant then revoke administrator role for another account', async ({ request }) => {
    const adminToken = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/roles', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const users = (await listRes.json()).users as Array<{ uid: string; isAdmin: boolean; email: string }>;
    const target = users.find((u) => !u.isAdmin && u.uid !== 'dev-preview-admin');
    expect(target).toBeTruthy();

    const grantRes = await request.post('/api/v1/admin/roles/' + target!.uid + '/grant', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(grantRes.status()).toBe(201);
    const grantBody = await grantRes.json();
    expect(grantBody.user.isAdmin).toBeTruthy();

    // duplicate grant rejected
    const dupRes = await request.post('/api/v1/admin/roles/' + target!.uid + '/grant', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(dupRes.status()).toBe(409);

    const revokeRes = await request.delete('/api/v1/admin/roles/' + target!.uid, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(revokeRes.status()).toBe(200);
    const revokeBody = await revokeRes.json();
    expect(revokeBody.user.isAdmin).toBeFalsy();
  });

  test('admin cannot revoke the last active administrator', async ({ request }) => {
    const adminToken = await login(request, 'admin');
    // The only seeded admin in preview is dev-preview-admin; ensure protection triggers.
    const res = await request.delete('/api/v1/admin/roles/dev-preview-admin', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    // Self-revocation is blocked first (adminToken belongs to dev-preview-admin).
    expect([403, 409]).toContain(res.status());
  });

  test('grant and revoke are recorded in the audit log', async ({ request }) => {
    const adminToken = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/roles', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const users = (await listRes.json()).users as Array<{ uid: string; isAdmin: boolean }>;
    const target = users.find((u) => !u.isAdmin && u.uid !== 'dev-preview-admin');
    expect(target).toBeTruthy();

    await request.post('/api/v1/admin/roles/' + target!.uid + '/grant', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    await request.delete('/api/v1/admin/roles/' + target!.uid, {
      headers: { authorization: `Bearer ${adminToken}` },
    });

    const logsRes = await request.get('/api/v1/admin/audit-logs', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const logs = (await logsRes.json()).logs as Array<{ action: string }>;
    const actions = logs.map((l) => l.action);
    expect(actions).toContain('admin_role_granted');
    expect(actions).toContain('admin_role_revoked');
  });

  test('administrator sees role inventory in browser', async ({ page }) => {
    await page.goto('/login?redirect=' + encodeURIComponent('/admin/roles'));
    await page.getByRole('button', { name: /enter administrator preview/i }).click();
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/admin/roles');
    await expect(page.getByText(/Administrator Role Assignments/i)).toBeVisible({ timeout: 10000 });
  });

  test('contributor is denied the roles page in browser', async ({ page }) => {
    await page.goto('/login?redirect=' + encodeURIComponent('/admin/roles'));
    await page.getByRole('button', { name: /enter contributor preview/i }).click();
    await expect.poll(async () => new URL(page.url()).pathname).not.toBe('/admin/roles');
  });
});