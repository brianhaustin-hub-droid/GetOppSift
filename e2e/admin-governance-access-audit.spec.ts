import { test, expect } from '@playwright/test';

async function login(request: import('@playwright/test').APIRequestContext, role: 'admin' | 'contributor' | 'company') {
  const res = await request.post('/api/v1/auth/preview/login', { data: { role } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.token as string;
}

test.describe('admin governance access audit', () => {
  test('unauthenticated visitor cannot access protected admin overview', async ({ request }) => {
    const res = await request.get('/api/v1/admin/overview');
    expect(res.status()).toBe(401);
  });

  test('contributor cannot access admin overview', async ({ request }) => {
    const token = await login(request, 'contributor');
    const res = await request.get('/api/v1/admin/overview', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test('company user cannot access admin company management', async ({ request }) => {
    const token = await login(request, 'company');
    const res = await request.get('/api/v1/admin/companies', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test.skip('company user cannot access another organization through header selection', async () => {
    // The demo/preview company session has one fixed organization, so the
    // persistent-mode membership selection header cannot be exercised here.
    // Persistent router validates X-OppSift-Organization-Id in
    // server/services/supabase/membershipContext.ts.
  });

  test('contributor cannot access another contributor assessment result through admin API', async ({ request }) => {
    const token = await login(request, 'contributor');
    const res = await request.get('/api/v1/admin/assessment-attempts/att-prev-1', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test('administrative APIs reject unauthorized roles', async ({ request }) => {
    const contributorToken = await login(request, 'contributor');
    const companyToken = await login(request, 'company');
    const adminRes1 = await request.get('/api/v1/admin/audit-logs', {
      headers: { authorization: `Bearer ${contributorToken}` },
    });
    const adminRes2 = await request.get('/api/v1/admin/audit-logs', {
      headers: { authorization: `Bearer ${companyToken}` },
    });
    expect(adminRes1.status()).toBe(403);
    expect(adminRes2.status()).toBe(403);
  });

  test('authorized admin operations remain accessible', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.get('/api/v1/admin/overview', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.ok()).toBeTruthy();
  });
});
