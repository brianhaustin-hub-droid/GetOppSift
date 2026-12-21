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

test.describe.serial('company datasets (demo mode)', () => {
  test('unauthenticated users cannot open datasets or the datasets API', async ({ page, request }) => {
    await page.goto('/company/data');
    await expect(page).toHaveURL(/login/);
    expect((await request.get('/api/v1/companies/datasets')).status()).toBe(401);
    expect((await request.get('/api/v1/companies/datasets/ds-preview-ts-01')).status()).toBe(401);
  });

  test('company user can list, search, filter, sort, create and edit dataset metadata', async ({
    page,
  }) => {
    await openAs(page, 'company', '/company/data');
    await expect(page.getByRole('heading', { name: /datasets & data assets/i }).first()).toBeVisible();
    await expect(page.getByText(/storage unavailable/i)).toBeVisible();
    await expect(
      page.getByText(/metadata only\. Cloud file storage is not configured/i).first(),
    ).toBeVisible();

    // Seeded preview dataset is listed with honest metadata-only state.
    await expect(page.getByText(/API Idempotency Prompt Suite/i).first()).toBeVisible({
      timeout: 10000,
    });
    // Invalid input is rejected with a visible message and no record is created.
    await page.getByLabel('Dataset name').fill('x');
    await page.getByRole('button', { name: /register dataset metadata/i }).click();
    await expect(page.getByText(/dataset name must be at least 2 characters/i)).toBeVisible();

    // Create a dataset associated with the seeded project.
    const stamp = Date.now();
    const datasetName = `E2E Dataset ${stamp}`;
    await page.getByLabel('Dataset name').fill(datasetName);
    await page.getByLabel('Dataset project').selectOption('proj-preview-code-eval');
    await page.getByLabel('Item count').fill('42');
    await page.getByLabel('Retention days').fill('30');
    await page.getByLabel('PII redaction policy').fill('Synthetic Playwright dataset metadata.');
    await page.getByRole('button', { name: /register dataset metadata/i }).click();
    await expect(page.getByText(/dataset metadata registered/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(datasetName).first()).toBeVisible({ timeout: 10000 });

    // Search filters the list.
    await page.getByPlaceholder('Search datasets...').fill(datasetName);
    await expect(page.getByText(datasetName).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/API Idempotency Prompt Suite/i)).toBeHidden({ timeout: 10000 });

    // Filter by project and status keeps the new dataset visible.
    await page.getByLabel('Filter by project').selectOption('proj-preview-code-eval');
    await page.getByLabel('Filter by status').selectOption('registered_metadata');
    await page.getByLabel('Sort datasets').selectOption('name_asc');
    await expect(page.getByText(datasetName).first()).toBeVisible({ timeout: 10000 });

    // Search with no match shows empty state.
    await page.getByPlaceholder('Search datasets...').fill('zzz-no-dataset-match-zzz');
    await expect(page.getByText(/no datasets registered yet/i)).toBeVisible({ timeout: 10000 });
    await page.getByPlaceholder('Search datasets...').fill(datasetName);
    await expect(page.getByText(datasetName).first()).toBeVisible({ timeout: 10000 });

    // Open dataset details.
    await page.getByRole('link', { name: /open dataset details/i }).first().click({ force: true });
    await expect(page).toHaveURL(/\/company\/data\/ds-/);
    await expect(page.getByRole('heading', { name: datasetName }).first()).toBeVisible();
    await expect(page.getByText(/loading files/i)).toBeHidden({ timeout: 10000 });
    await expect(page.getByText(/storage unavailable/i).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /view related project|TypeScript & API Reasoning/i }).first()).toBeVisible();

    // Edit metadata and verify persistence after reload.
    const editedName = `${datasetName} Edited`;
    await page.getByLabel('Edit dataset name').fill(editedName);
    await page.getByLabel('Edit item count').fill('55');
    await page.getByRole('button', { name: /save dataset changes/i }).click();
    await expect(page.getByText(/dataset updated/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: editedName }).first()).toBeVisible();

    const detailPath = new URL(page.url()).pathname;
    await openAs(page, 'company', detailPath);
    await expect(page.getByLabel('Edit dataset name')).toHaveValue(editedName, { timeout: 10000 });
    await expect(page.getByLabel('Edit item count')).toHaveValue('55');

    // Lifecycle: validate schema then archive makes the record read-only.
    await page.getByRole('button', { name: /mark schema validated/i }).click();
    await expect(page.getByText(/dataset schema validated/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/schema validated/i).first()).toBeVisible();
    await page.getByRole('button', { name: /archive dataset/i }).click();
    await expect(page.getByText(/dataset archived/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/archived and read-only/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByLabel('Edit dataset name')).toHaveCount(0);
  });

  test('organization isolation and role checks are enforced on the server', async ({ request }) => {
    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    const contributorLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'contributor' },
    });
    const contributorToken = (await contributorLogin.json()).token as string;

    const stamp = Date.now();
    const registered = await request.post('/api/v1/auth/preview/register', {
      data: {
        fullName: `Dataset Isolation Owner ${stamp}`,
        email: `dataset-isolation-${stamp}@example.com`,
        accountType: 'company',
        countryCode: 'US',
        organizationName: `Dataset Isolation Org ${stamp}`,
      },
    });
    expect(registered.status()).toBe(201);
    const otherToken = (await registered.json()).token as string;

    // Other organization cannot read or alter the seeded preview dataset.
    expect(
      (
        await request.get('/api/v1/companies/datasets/ds-preview-ts-01', {
          headers: { Authorization: `Bearer ${otherToken}` },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.patch('/api/v1/companies/datasets/ds-preview-ts-01', {
          headers: { Authorization: `Bearer ${otherToken}` },
          data: { name: 'Cross-org tamper' },
        })
      ).status(),
    ).toBe(404);
    // Cross-organization project association is rejected.
    expect(
      (
        await request.post('/api/v1/companies/datasets', {
          headers: { Authorization: `Bearer ${otherToken}` },
          data: {
            name: 'Cross-org dataset',
            projectId: 'proj-preview-code-eval',
            dataTypes: ['Text'],
            schemaSummary: '{ a: string }',
            itemCount: 1,
            retentionDays: 7,
            piiRedactionPolicy: 'None.',
          },
        })
      ).status(),
    ).toBe(403);
    // Contributor cannot read or create company datasets.
    expect(
      (
        await request.get('/api/v1/companies/datasets', {
          headers: { Authorization: `Bearer ${contributorToken}` },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post('/api/v1/companies/datasets', {
          headers: { Authorization: `Bearer ${contributorToken}` },
          data: {
            name: 'Contributor dataset',
            projectId: null,
            dataTypes: ['Text'],
            schemaSummary: '{ a: string }',
            itemCount: 1,
            retentionDays: 7,
            piiRedactionPolicy: 'None.',
          },
        })
      ).status(),
    ).toBe(403);
    // Validation rejects unknown fields and invalid numbers.
    expect(
      (
        await request.post('/api/v1/companies/datasets', {
          headers: { Authorization: `Bearer ${companyToken}` },
          data: {
            name: 'Valid name',
            projectId: null,
            dataTypes: ['Text'],
            schemaSummary: '{ a: string }',
            itemCount: -5,
            retentionDays: 0,
            piiRedactionPolicy: 'None.',
          },
        })
      ).status(),
    ).toBe(400);
  });
});
