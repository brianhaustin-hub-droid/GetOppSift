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

test.describe.serial('company project editing (demo mode)', () => {
  test('unauthenticated users cannot open project editing', async ({ page }) => {
    await page.goto('/company/projects/proj-preview-code-eval/edit');
    await expect(page).toHaveURL(/login/);
  });

  test('company admin can open and update a project specification', async ({ page }) => {
    await page.goto('/login?redirect=/company/projects/proj-preview-code-eval/edit');
    await enterPreview(page, 'company');
    await expect(page).toHaveURL(/\/company\/projects\/proj-preview-code-eval\/edit/);

    const updatedTitle = `TypeScript & API Reasoning Calibration (Preview Project) ${Date.now()}`;
    const titleInput = page.locator('form input').first();
    await expect(titleInput).not.toHaveValue('', { timeout: 10000 });
    await titleInput.fill(updatedTitle);
    await page.getByRole('button', { name: /save changes/i }).click();

    await expect(page.getByText(/project configuration saved/i)).toBeVisible({ timeout: 10000 });
    await expect(titleInput).toHaveValue(updatedTitle);
  });
});
