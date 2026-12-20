import { test, expect } from '@playwright/test';

async function login(request: import('@playwright/test').APIRequestContext, role: 'admin' | 'contributor' | 'company') {
  const res = await request.post('/api/v1/auth/preview/login', { data: { role } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.token as string;
}

test.describe.serial('admin audit integrity', () => {
  test('unauthenticated visitor cannot read audit logs', async ({ request }) => {
    const res = await request.get('/api/v1/admin/audit-logs');
    expect(res.status()).toBe(401);
  });

  test('contributor cannot read audit logs', async ({ request }) => {
    const token = await login(request, 'contributor');
    const res = await request.get('/api/v1/admin/audit-logs', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status()).toBe(403);
  });

  test('company user cannot read audit logs', async ({ request }) => {
    const token = await login(request, 'company');
    const res = await request.get('/api/v1/admin/audit-logs', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status()).toBe(403);
  });

  test('admin can read audit logs', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.get('/api/v1/admin/audit-logs', { headers: { authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.logs)).toBeTruthy();
  });

  test('audit logs contain expected events after governance actions', async ({ request }) => {
    const token = await login(request, 'admin');
    // trigger an account suspension + reactivation
    const listRes = await request.get('/api/v1/admin/accounts', { headers: { authorization: `Bearer ${token}` } });
    const users = (await listRes.json()).users as Array<{ uid: string; accountType: string; accountStatus: string }>;
    const target = users.find((u) => u.accountType === 'contributor' && u.uid !== 'dev-preview-admin' && u.accountStatus === 'active');
    expect(target).toBeTruthy();
    await request.post('/api/v1/admin/accounts/' + target!.uid + '/suspend', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'audit integrity test' },
    });
    await request.post('/api/v1/admin/accounts/' + target!.uid + '/reactivate', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'audit integrity restore' },
    });
    const logsRes = await request.get('/api/v1/admin/audit-logs', { headers: { authorization: `Bearer ${token}` } });
    const logs = (await logsRes.json()).logs as Array<{ action: string }>;
    const actions = logs.map((l) => l.action);
    expect(actions).toContain('account_suspended');
    expect(actions).toContain('account_reactivated');
  });

  test('organization suspension generates audit event', async ({ request }) => {
    const token = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    const orgs = (await listRes.json()).companies as Array<{ id: string; organizationStatus?: string; status?: string }>;
    const target = orgs.find((o) => (o.organizationStatus || o.status || 'active') === 'active');
    expect(target).toBeTruthy();
    await request.post('/api/v1/admin/companies/' + target!.id + '/suspend', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'audit integrity org test' },
    });
    await request.post('/api/v1/admin/companies/' + target!.id + '/reactivate', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'audit integrity org restore' },
    });
    const logsRes = await request.get('/api/v1/admin/audit-logs', { headers: { authorization: `Bearer ${token}` } });
    const logs = (await logsRes.json()).logs as Array<{ action: string }>;
    const actions = logs.map((l) => l.action);
    expect(actions).toContain('organization_suspended');
    expect(actions).toContain('organization_reactivated');
  });

  test('audit log cannot be modified via API (no update/delete endpoints)', async ({ request }) => {
    const token = await login(request, 'admin');
    // There is no PUT/PATCH/DELETE route for audit logs; expect 404/405
    const del = await request.delete('/api/v1/admin/audit-logs', { headers: { authorization: `Bearer ${token}` } });
    expect([404, 405, 401, 403]).toContain(del.status());
  });

  test('administrator sees audit logs in browser', async ({ page }) => {
    await page.goto('/login?redirect=' + encodeURIComponent('/admin/audit-logs'));
    await page.getByRole('button', { name: /enter administrator preview/i }).click();
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/admin/audit-logs');
  });
});
