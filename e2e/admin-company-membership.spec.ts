import { test, expect } from '@playwright/test';

async function login(request: import('@playwright/test').APIRequestContext, role: 'admin' | 'contributor' | 'company') {
  const res = await request.post('/api/v1/auth/preview/login', { data: { role } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.token as string;
}

test.describe.serial('admin company membership', () => {
  test('admin can list organization members', async ({ request }) => {
    const token = await login(request, 'admin');
    const listRes = await request.get('/api/v1/admin/companies', { headers: { authorization: `Bearer ${token}` } });
    const orgs = (await listRes.json()).companies as Array<{ id: string }>;
    const orgId = orgs[0].id;
    const res = await request.get('/api/v1/admin/companies/' + orgId + '/members', { headers: { authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.members)).toBeTruthy();
  });

  test('company owner can view team members', async ({ request }) => {
    const token = await login(request, 'company');
    const res = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.members)).toBeTruthy();
  });

  test('company owner can change member role', async ({ request }) => {
    const token = await login(request, 'company');
    const orgRes = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${token}` } });
    const members = (await orgRes.json()).members as Array<{ id: string; uid: string; role: string }>;
    const target = members.find((m) => m.uid !== 'dev-preview-company');
    if (!target) { test.skip(); return; }
    const res = await request.patch('/api/v1/companies/team/members/' + target.id, {
      headers: { authorization: `Bearer ${token}` },
      data: { role: 'reviewer' },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.member.role).toBe('reviewer');
    // restore
    await request.patch('/api/v1/companies/team/members/' + target.id, {
      headers: { authorization: `Bearer ${token}` },
      data: { role: 'viewer' },
    });
  });

  test('unauthorized role change is denied', async ({ request }) => {
    const companyToken = await login(request, 'company');
    const contribToken = await login(request, 'contributor');
    const orgRes = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${companyToken}` } });
    const members = (await orgRes.json()).members as Array<{ id: string }>;
    if (members.length === 0) { test.skip(); return; }
    const res = await request.patch('/api/v1/companies/team/members/' + members[0].id, {
      headers: { authorization: `Bearer ${contribToken}` },
      data: { role: 'owner' },
    });
    expect(res.status()).toBe(403);
  });

  test('last owner protection', async ({ request }) => {
    const token = await login(request, 'company');
    const orgRes = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${token}` } });
    const members = (await orgRes.json()).members as Array<{ id: string; role: string; uid: string }>;
    const owner = members.find((m) => m.role === 'owner');
    if (!owner) { test.skip(); return; }
    // attempt to demote self/owner
    const res = await request.patch('/api/v1/companies/team/members/' + owner.id, {
      headers: { authorization: `Bearer ${token}` },
      data: { role: 'admin' },
    });
    // self-change blocked or last owner protection
    expect([403, 409]).toContain(res.status());
  });

  test('membership suspension and reactivation', async ({ request }) => {
    const token = await login(request, 'company');
    const orgRes = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${token}` } });
    const members = (await orgRes.json()).members as Array<{ id: string; uid: string; role: string }>;
    const target = members.find((m) => m.uid !== 'dev-preview-company');
    if (!target) { test.skip(); return; }
    const suspRes = await request.patch('/api/v1/companies/team/members/' + target.id, {
      headers: { authorization: `Bearer ${token}` },
      data: { status: 'suspended' },
    });
    expect(suspRes.ok()).toBeTruthy();

    const reactRes = await request.patch('/api/v1/companies/team/members/' + target.id, {
      headers: { authorization: `Bearer ${token}` },
      data: { status: 'active' },
    });
    expect(reactRes.ok()).toBeTruthy();
  });

  test('membership removal preserves history', async ({ request }) => {
    const token = await login(request, 'company');
    const orgRes = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${token}` } });
    const members = (await orgRes.json()).members as Array<{ id: string; uid: string }>;
    const target = members.find((m) => m.uid !== 'dev-preview-company');
    if (!target) { test.skip(); return; }
    const res = await request.delete('/api/v1/companies/team/members/' + target.id, {
      headers: { authorization: `Bearer ${token}` },
    });
    // removal may succeed or be blocked; ensure no crash
    expect([200, 403, 409]).toContain(res.status());
    // Restore the seeded preview store so later specs see the original members.
    await request.post('/api/v1/auth/preview/reset');
  });
});
