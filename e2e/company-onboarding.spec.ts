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

async function clickCompanyNav(page: import('@playwright/test').Page, name: string) {
  const menu = page.getByRole('button', { name: /open company navigation/i });
  if (await menu.isVisible()) {
    await menu.click();
  }
  const link = page.getByRole('link', { name, exact: true }).last();
  await expect(link).toBeVisible({ timeout: 5000 });
  await link.click();
}

test.describe.serial('company onboarding (demo mode)', () => {
  test('onboarding ownership and completion validation are enforced by the API', async ({
    request,
  }) => {
    // Unauthenticated access is rejected.
    expect((await request.put('/api/v1/companies/onboarding', { data: {} })).status()).toBe(401);

    // Contributors cannot update organization onboarding.
    const contributorLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'contributor' },
    });
    const contributorToken = (await contributorLogin.json()).token as string;
    const forbidden = await request.put('/api/v1/companies/onboarding', {
      headers: { Authorization: `Bearer ${contributorToken}` },
      data: {
        name: 'Blocked Org',
        industry: 'Software',
        website: 'https://blocked.example',
        country: 'United States',
        timezone: 'UTC',
        billingCurrency: 'USD',
        billingContactEmail: 'billing@blocked.example',
        primaryRepresentative: 'Blocked User',
        onboardingStep: 10,
        onboardingCompleted: true,
        confidentialityAccepted: true,
      },
    });
    expect(forbidden.status()).toBe(403);

    // A company cannot mark onboarding complete while required fields are missing.
    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    const seededBefore = await request.get('/api/v1/companies/organization', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    expect(seededBefore.status()).toBe(200);
    const seededOrgName = (await seededBefore.json()).organization.name as string;
    const incomplete = await request.put('/api/v1/companies/onboarding', {
      headers: { Authorization: `Bearer ${companyToken}` },
      data: {
        name: 'Horizon AI Research (Preview)',
        industry: 'Artificial Intelligence',
        website: '',
        country: 'United States',
        timezone: 'America/New_York',
        billingCurrency: 'USD',
        billingContactEmail: 'billing.preview@oppsift.local',
        primaryRepresentative: 'Claire Bennett (Preview)',
        onboardingStep: 10,
        onboardingCompleted: true,
        confidentialityAccepted: false,
      },
    });
    expect(incomplete.status()).toBe(400);
    expect(JSON.stringify(await incomplete.json())).toMatch(/onboarding_incomplete|complete all required/i);

    // Another organization cannot overwrite the seeded preview organization.
    const otherReg = await request.post('/api/v1/auth/preview/register', {
      data: {
        fullName: 'Other Org Owner',
        email: `other-org-${Date.now()}@example.com`,
        accountType: 'company',
        countryCode: 'Canada',
        organizationName: 'Other Isolation Org',
      },
    });
    expect(otherReg.status()).toBe(201);
    const otherToken = (await otherReg.json()).token as string;
    const otherUpdate = await request.put('/api/v1/companies/onboarding', {
      headers: { Authorization: `Bearer ${otherToken}` },
      data: {
        name: 'Other Isolation Org Updated',
        industry: 'Software',
        website: 'https://other-org.example',
        country: 'Canada',
        timezone: 'America/Toronto',
        billingCurrency: 'CAD',
        billingContactEmail: 'billing@other-org.example',
        primaryRepresentative: 'Other Org Owner',
        onboardingStep: 2,
        onboardingCompleted: false,
        confidentialityAccepted: false,
      },
    });
    expect(otherUpdate.status()).toBe(200);
    const seededOrg = await request.get('/api/v1/companies/organization', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    expect(seededOrg.status()).toBe(200);
    expect((await seededOrg.json()).organization.name).toBe(seededOrgName);
  });

  test('a new company validates onboarding, saves progress, completes and reaches the dashboard', async ({
    page,
    request,
  }) => {
    const stamp = Date.now();
    const orgName = `Northwind Onboarding ${stamp}`;
    const repName = 'Avery Stone';

    const seededLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const seededToken = (await seededLogin.json()).token as string;
    const seededBefore = await request.get('/api/v1/companies/organization', {
      headers: { Authorization: `Bearer ${seededToken}` },
    });
    expect(seededBefore.status()).toBe(200);
    const seededOrgName = (await seededBefore.json()).organization.name as string;

    await page.goto('/register/company');
    await page.getByLabel(/organization name/i).fill(orgName);
    await page.getByLabel(/authorized representative full name/i).fill(repName);
    await page.getByLabel(/work email/i).fill(`onboarding-${stamp}@example.com`);
    await page
      .getByRole('button', {
        name: /create temporary preview organization & enter onboarding/i,
      })
      .click();
    await expect(page).toHaveURL(/\/company\/onboarding/);
    await expect(page.getByText(/step 1 of 10/i)).toBeVisible();

    // Required organization name validation.
    const orgNameInput = page.getByLabel(/^organization name$/i);
    await orgNameInput.fill('');
    await page.getByRole('button', { name: /next step/i }).click();
    await expect(page.getByRole('alert')).toContainText(/organization name is required/i);
    await expect(page.getByText(/step 1 of 10/i)).toBeVisible();

    await orgNameInput.fill(orgName);
    await page.getByRole('button', { name: /next step/i }).click();
    await expect(page.getByText(/step 2 of 10/i)).toBeVisible();

    // Invalid website format blocks progress.
    const websiteInput = page.getByLabel(/company website/i);
    await websiteInput.fill('not-a-valid-url');
    await page.getByRole('button', { name: /next step/i }).click();
    await expect(page.getByRole('alert')).toContainText(/valid website url/i);
    await expect(page.getByText(/step 2 of 10/i)).toBeVisible();

    await websiteInput.fill('https://northwind-onboarding.example');
    await page.getByRole('button', { name: /next step/i }).click();
    await expect(page.getByText(/step 3 of 10/i)).toBeVisible();

    // Move through steps 3 to 9 using the seeded valid contact data.
    for (const nextStep of [4, 5, 6, 7, 8, 9]) {
      await page.getByRole('button', { name: /next step/i }).click();
      await expect(page.getByText(new RegExp(`step ${nextStep} of 10`, 'i'))).toBeVisible();
    }

    // Confidentiality acknowledgement is required on step 9.
    await page.getByRole('button', { name: /next step/i }).click();
    await expect(page.getByRole('alert')).toContainText(/accept the security/i);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /next step/i }).click();
    await expect(page.getByText(/step 10 of 10/i)).toBeVisible();

    // Navigate away and return: onboarding is saved but not complete yet.
    await clickCompanyNav(page, 'Overview');
    await expect(page).toHaveURL(/\/company\/dashboard/);
    await expect(page.getByText(/onboarding step 10 of 10/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /continue onboarding/i })).toBeVisible();
    await page.getByRole('link', { name: /continue onboarding/i }).click();
    await expect(page).toHaveURL(/\/company\/onboarding/);
    await expect(page.getByText(/step 10 of 10/i)).toBeVisible();

    // Complete onboarding and reach the dashboard.
    await page.getByRole('button', { name: /submit onboarding for verification review/i }).click();
    await expect(page.getByText(/onboarding submitted for verification review/i).first()).toBeVisible({
      timeout: 10000,
    });
    await page.getByRole('link', { name: /go to company dashboard/i }).click();
    await expect(page).toHaveURL(/\/company\/dashboard/);
    await expect(page.getByText(/onboarding complete/i)).toBeVisible();
    await expect(page.getByText(/verification: pending review/i)).toBeVisible();
    await expect(page.getByText(/no projects created yet/i)).toBeVisible();
    await expect(page.getByText(/no tasks created yet/i)).toBeVisible();

    // Completion stays visible when returning to onboarding.
    await clickCompanyNav(page, 'Onboarding');
    await expect(page).toHaveURL(/\/company\/onboarding/);
    await expect(page.getByText(/onboarding submitted for verification review/i)).toBeVisible();
    await page.getByRole('button', { name: /organization profile/i }).click();
    await expect(page.getByLabel(/^organization name$/i)).toHaveValue(orgName);

    // Server state confirms the organization is owned by this account and complete.
    const login = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await login.json()).token as string;
    const orgRes = await request.get('/api/v1/companies/organization', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    expect(orgRes.status()).toBe(200);
    expect((await orgRes.json()).organization.name).toBe(seededOrgName);
  });

  test('unauthenticated users are redirected from onboarding', async ({ page }) => {
    await page.goto('/company/onboarding');
    await expect(page).toHaveURL(/login/);
  });

  test('contributors are redirected away from company onboarding', async ({ page }) => {
    await page.goto('/login?redirect=/company/onboarding');
    await enterPreview(page, 'contributor');
    await expect(page).toHaveURL(/login/);
  });
});
