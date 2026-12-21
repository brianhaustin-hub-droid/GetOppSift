import { test, expect } from '@playwright/test';

async function login(request: import('@playwright/test').APIRequestContext, role: 'admin' | 'contributor' | 'company') {
  const res = await request.post('/api/v1/auth/preview/login', { data: { role } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.token as string;
}

test.describe.serial('admin organization management', () => {
  test('unauthenticated visitor cannot list organizations', async ({ request }) => {
    const res = await request.get('/api/v1/admin/companies');
    expect(res.status()).toBe(401);
  });

  test('contributor cannot list organizations', async ({ request }) => {
    const token = await login(request, 'contributor');
    const res = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status()).toBe(403);
  });

  test('company user cannot list organizations', async ({ request }) => {
    const token = await login(request, 'company');
    const res = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status()).toBe(403);
  });

  test('admin can list organizations', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.companies)).toBeTruthy();
    expect(body.companies.length).toBeGreaterThan(0);
  });

  test('admin can search organizations', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.get('/api/v1/admin/companies?q=Horizon', { headers: { authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.companies)).toBeTruthy();
  });

  test('admin can view organization details', async ({ request }) => {
    const token = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    const orgs = (await listRes.json()).companies as Array<{ id: string }>;
    const orgId = orgs[0].id;
    const res = await request.get('/api/v1/admin/companies/' + orgId, { headers: { authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.organization || body.company).toBeTruthy();
  });

  test('suspend requires reason', async ({ request }) => {
    const token = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    const orgs = (await listRes.json()).companies as Array<{ id: string }>;
    const orgId = orgs[0].id;
    const res = await request.post('/api/v1/admin/companies/' + orgId + '/suspend', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'ab' },
    });
    expect(res.status()).toBe(400);
  });

  test('admin can suspend and reactivate an organization', async ({ request }) => {
    const token = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    const orgs = (await listRes.json()).companies as Array<{ id: string; organizationStatus?: string; status?: string }>;
    const target = orgs.find((o) => (o.organizationStatus || o.status || 'active') === 'active');
    expect(target).toBeTruthy();
    const orgId = target!.id;

    const suspRes = await request.post('/api/v1/admin/companies/' + orgId + '/suspend', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'policy violation test' },
    });
    expect(suspRes.ok()).toBeTruthy();
    const suspBody = await suspRes.json();
    const suspOrg = suspBody.organization || suspBody.company;
    expect(suspOrg.organizationStatus || suspOrg.status).toBe('suspended');

    const dupRes = await request.post('/api/v1/admin/companies/' + orgId + '/suspend', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'duplicate suspension' },
    });
    expect(dupRes.status()).toBe(409);

    const reactRes = await request.post('/api/v1/admin/companies/' + orgId + '/reactivate', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'reinstated after review' },
    });
    expect(reactRes.ok()).toBeTruthy();
    const reactBody = await reactRes.json();
    const reactOrg = reactBody.organization || reactBody.company;
    expect(reactOrg.organizationStatus || reactOrg.status).toBe('active');

    const dupReact = await request.post('/api/v1/admin/companies/' + orgId + '/reactivate', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'duplicate reactivation' },
    });
    expect(dupReact.status()).toBe(409);
  });

  test('organization status events are recorded', async ({ request }) => {
    const token = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    const orgs = (await listRes.json()).companies as Array<{ id: string }>;
    const orgId = orgs[0].id;
    const res = await request.get('/api/v1/admin/companies/' + orgId + '/status-events', { headers: { authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
  });

  test('audit log records organization suspension', async ({ request }) => {
    const token = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    const orgs = (await listRes.json()).companies as Array<{ id: string; organizationStatus?: string; status?: string }>;
    const target = orgs.find((o) => (o.organizationStatus || o.status || 'active') === 'active');
    expect(target).toBeTruthy();
    await request.post('/api/v1/admin/companies/' + target!.id + '/suspend', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'audit test suspension' },
    });
    await request.post('/api/v1/admin/companies/' + target!.id + '/reactivate', {
      headers: { authorization: `Bearer ${token}` },
      data: { reason: 'audit test reactivation' },
    });
    const logsRes = await request.get('/api/v1/admin/audit-logs', { headers: { authorization: `Bearer ${token}` } });
    const logs = (await logsRes.json()).logs as Array<{ action: string }>;
    const actions = logs.map((l) => l.action);
    expect(actions).toContain('organization_suspended');
    expect(actions).toContain('organization_reactivated');
  });

  test('administrator sees companies in browser', async ({ page }) => {
    await page.goto('/login?redirect=' + encodeURIComponent('/admin/companies'));
    await page.getByRole('button', { name: /enter administrator preview/i }).click();
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/admin/companies');
  });
});
