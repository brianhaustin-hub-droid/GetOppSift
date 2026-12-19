import { test, expect } from '@playwright/test';

async function enterPreview(
  page: import('@playwright/test').Page,
  role: 'contributor' | 'company' | 'admin',
  destination: string,
) {
  await page.goto('/login');
  const label =
    role === 'contributor'
      ? /enter contributor preview/i
      : role === 'company'
        ? /enter company preview/i
        : /enter administrator preview/i;
  await page.getByRole('button', { name: label }).click();
  await expect(page).toHaveURL(new RegExp(destination.replace(/\//g, '\\/')));
}

test.describe.serial('company task lifecycle (demo mode)', () => {
  test('unauthenticated users are redirected to login', async ({ page }) => {
    await page.goto('/company/tasks');
    await expect(page).toHaveURL(/login/);
  });

  test('contributor cannot open company workspace', async ({ page }) => {
    await enterPreview(page, 'contributor', '/contributor/dashboard');
    await page.goto('/company/tasks');
    await expect(page).toHaveURL(/login/);
  });

  test('company cannot open contributor workspace', async ({ page }) => {
    await enterPreview(page, 'company', '/company/dashboard');
    await page.goto('/contributor/tasks');
    await expect(page).toHaveURL(/login/);
  });

  test('contributor cannot open admin console', async ({ page }) => {
    await enterPreview(page, 'contributor', '/contributor/dashboard');
    await page.goto('/admin/dashboard');
    await expect(page).toHaveURL(/login/);
  });

  test('contributor submissions empty state renders', async ({ page }) => {
    await enterPreview(page, 'contributor', '/contributor/dashboard');
    await page.goto('/contributor/submissions');
    await expect(page.getByText(/no task submissions recorded yet/i)).toBeVisible();
  });

  test('company can create, publish, and assign a task', async ({ page }) => {
    await enterPreview(page, 'company', '/company/dashboard');
    await page.goto('/company/tasks');

    await expect(page.getByText(/task authoring/i)).toBeVisible();

    const title = `E2E Task ${Date.now()}`;
    await page.getByLabel(/draft task title/i).fill(title);
    await page.getByLabel(/instructions/i).fill('Complete the evaluation carefully.');
    await page.getByLabel(/required skills/i).fill('TypeScript, Testing');

    await page.getByRole('button', { name: /add draft task/i }).click();
    await expect(page.getByText(title)).toBeVisible();

    const card = page.locator('div').filter({ hasText: title }).first();
    await card.getByRole('button', { name: /publish/i }).click();
    await expect(card.getByText(/published/i)).toBeVisible();

    await card.getByRole('button', { name: /assign contributor/i }).click();
    await card.getByRole('button', { name: /search/i }).click();

    const select = card.locator('select');
    await expect(select.locator('option')).not.toHaveCount(1);
    await select.selectOption({ index: 1 });
    await card.getByRole('button', { name: /^assign$/i }).click();
    await expect(page.getByText(/contributor assigned/i)).toBeVisible();
  });

  test('contributor can submit a practice task and see it listed', async ({ page }) => {
    await enterPreview(page, 'contributor', '/contributor/dashboard');
    await page.goto('/contributor/workspace/practice-task-ranking');

    await expect(page.getByRole('button', { name: /submit task/i })).toBeVisible();
    await page.getByRole('button', { name: /submit task/i }).click();
    await expect(page.getByText(/submit task for review/i)).toBeVisible();
    await page.getByRole('button', { name: /confirm submission/i }).click();

    await expect(page).toHaveURL(/\/contributor\/submissions/);
    await expect(page.getByText(/awaiting review/i)).toBeVisible();
  });

  test('company can review the seeded submission', async ({ page }) => {
    await enterPreview(page, 'company', '/company/dashboard');
    await page.goto('/company/quality');

    await expect(page.getByText(/evaluate http idempotency model responses/i)).toBeVisible();
    const card = page
      .locator('div')
      .filter({ hasText: /evaluate http idempotency model responses/i })
      .first();
    await card.getByRole('button', { name: /approve deliverable/i }).click();
    await expect(card.getByText(/approved/i)).toBeVisible();
  });

  test('task list persists after reload', async ({ page }) => {
    await enterPreview(page, 'company', '/company/dashboard');
    await page.goto('/company/tasks');
    await page.reload();
    await expect(page.getByText(/task authoring/i)).toBeVisible();
  });
});
