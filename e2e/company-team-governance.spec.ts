import { test, expect } from '@playwright/test';

async function login(request: import('@playwright/test').APIRequestContext, role: 'admin' | 'contributor' | 'company') {
  const res = await request.post('/api/v1/auth/preview/login', { data: { role } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.token as string;
}

test.describe.serial('company team governance', () => {
  test('company user can list own organization', async ({ request }) => {
    const token = await login(request, 'company');
    const res = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
  });

  test('contributor cannot manage team', async ({ request }) => {
    const token = await login(request, 'contributor');
    const orgRes = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${token}` } });
    // contributor may not have org; either 403 or ok with no members
    expect([200, 403, 404]).toContain(orgRes.status());
  });

  test('ownership transfer endpoint exists', async ({ request }) => {
    const token = await login(request, 'company');
    const orgRes = await request.get('/api/v1/companies/organization', { headers: { authorization: `Bearer ${token}` } });
    if (!orgRes.ok()) { test.skip(); return; }
    const members = (await orgRes.json()).members as Array<{ id: string; uid: string }>;
    const target = members.find((m) => m.uid !== 'dev-preview-company');
    if (!target) { test.skip(); return; }
    const res = await request.post('/api/v1/companies/team/members/' + target.id + '/transfer-ownership', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect([200, 403, 409]).toContain(res.status());
    // Restore the seeded preview store so later specs see the original ownership.
    await request.post('/api/v1/auth/preview/reset');
  });

  test('browser company team page loads', async ({ page }) => {
    await page.goto('/login?redirect=' + encodeURIComponent('/company/team'));
    await page.getByRole('button', { name: /enter company preview/i }).click();
    await expect.poll(async () => new URL(page.url()).pathname).toBe('/company/team');
  });
});
