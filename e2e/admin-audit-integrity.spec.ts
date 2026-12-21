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

  test('admin can search and filter audit logs server-side', async ({ request }) => {
    const token = await login(request, 'admin');
    const auth = { authorization: `Bearer ${token}` };

    const byAction = await request.get('/api/v1/admin/audit-logs?action=account_suspended&pageSize=1', { headers: auth });
    expect(byAction.ok()).toBeTruthy();
    const actionBody = await byAction.json();
    expect(actionBody.logs.length).toBeLessThanOrEqual(1);
    expect(actionBody.logs.every((l: { action: string }) => l.action === 'account_suspended')).toBeTruthy();
    expect(typeof actionBody.total).toBe('number');
    expect(actionBody.pageSize).toBe(1);

    const byQuery = await request.get('/api/v1/admin/audit-logs?q=organization&pageSize=25', { headers: auth });
    expect(byQuery.ok()).toBeTruthy();
    const queryBody = await byQuery.json();
    expect(queryBody.logs.some((l: { action: string }) => l.action.startsWith('organization_'))).toBeTruthy();

    const byActor = await request.get('/api/v1/admin/audit-logs?actor=ops.admin@oppsift.local', { headers: auth });
    expect(byActor.ok()).toBeTruthy();
    const actorBody = await byActor.json();
    expect(actorBody.total).toBeGreaterThan(0);
    expect(actorBody.logs.every((l: { actorEmail: string }) => l.actorEmail === 'ops.admin@oppsift.local')).toBeTruthy();

    const byTarget = await request.get('/api/v1/admin/audit-logs?target=org-preview-horizon', { headers: auth });
    expect(byTarget.ok()).toBeTruthy();
    const targetBody = await byTarget.json();
    expect(targetBody.logs.some((l: { action: string }) => l.action === 'organization_suspended')).toBeTruthy();

    const byOrg = await request.get('/api/v1/admin/audit-logs?organizationId=org-preview-horizon', { headers: auth });
    expect(byOrg.ok()).toBeTruthy();
    const orgBody = await byOrg.json();
    expect(orgBody.logs.some((l: { action: string }) => l.action === 'organization_reactivated')).toBeTruthy();

    const future = await request.get('/api/v1/admin/audit-logs?from=2999-01-01T00:00:00.000Z', { headers: auth });
    expect(future.ok()).toBeTruthy();
    const futureBody = await future.json();
    expect(futureBody.total).toBe(0);
    expect(futureBody.logs.length).toBe(0);

    const sanitized = actionBody.logs[0]?.metadata;
    if (sanitized) {
      expect(JSON.stringify(sanitized)).not.toMatch(/token|secret|password/i);
    }
  });

  test('admin audit log API supports pagination and clamps page size', async ({ request }) => {
    const token = await login(request, 'admin');
    const auth = { authorization: `Bearer ${token}` };

    // Generate two more audited events so the preview store has multiple pages at pageSize=5.
    const listRes = await request.get('/api/v1/admin/accounts', { headers: auth });
    const users = (await listRes.json()).users as Array<{ uid: string; accountType: string; accountStatus: string }>;
    const target = users.find((u) => u.accountType === 'contributor' && u.uid !== 'dev-preview-admin' && u.accountStatus === 'active');
    expect(target).toBeTruthy();
    await request.post(`/api/v1/admin/accounts/${target!.uid}/suspend`, { headers: auth, data: { reason: 'pagination test' } });
    await request.post(`/api/v1/admin/accounts/${target!.uid}/reactivate`, { headers: auth, data: { reason: 'pagination test cleanup' } });

    const page1 = await request.get('/api/v1/admin/audit-logs?page=1&pageSize=1', { headers: auth });
    expect(page1.ok()).toBeTruthy();
    const p1 = await page1.json();
    const page2 = await request.get('/api/v1/admin/audit-logs?page=2&pageSize=1', { headers: auth });
    expect(page2.ok()).toBeTruthy();
    const p2 = await page2.json();
    expect(p1.total).toBeGreaterThanOrEqual(2);
    expect(p2.total).toBe(p1.total);
    expect(p1.logs.length).toBe(1);
    expect(p2.logs.length).toBe(1);
    expect(p1.logs[0].id).not.toBe(p2.logs[0].id);
    expect(p2.page).toBe(2);

    const clamped = await request.get('/api/v1/admin/audit-logs?page=0&pageSize=500', { headers: auth });
    expect(clamped.ok()).toBeTruthy();
    const c = await clamped.json();
    expect(c.page).toBe(1);
    expect(c.pageSize).toBe(100);
  });

  test('administrator can filter, paginate and open audit event details in browser', async ({ page }) => {
    await page.goto('/login?redirect=' + encodeURIComponent('/admin/audit-logs'));
    await page.getByRole('button', { name: /enter administrator preview/i }).click();
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/admin/audit-logs');
    await expect(page.getByRole('heading', { name: /audit events/i })).toBeVisible();

    // Search narrows the list.
    await page.getByLabel('Search audit events').fill('account_suspended');
    await expect(page.getByRole('button', { name: /Open audit event account_suspended/ }).first()).toBeVisible();

    // Clear filters, switch to 5 per page and navigate to page 2.
    await page.getByRole('button', { name: 'Clear Filters' }).click();
    await page.getByLabel('Audit page size').selectOption('5');
    await expect(page.getByText(/Page 1 of/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(/Page 2 of/)).toBeVisible();
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(page.getByText(/Page 1 of/)).toBeVisible();

    // Open an event detail panel.
    await page.getByRole('button', { name: /Open audit event/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Event Details' })).toBeVisible();
    await expect(page.getByText('Operation', { exact: true })).toBeVisible();
    await expect(page.getByText('Actor', { exact: true })).toBeVisible();
    await expect(page.getByText('Target', { exact: true })).toBeVisible();
    await expect(page.getByText('Metadata', { exact: true })).toBeVisible();
  });
});
