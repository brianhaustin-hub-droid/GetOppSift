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

test('company assignment becomes visible in the contributor workspace (demo mode)', async ({ browser }) => {
  const companyContext = await browser.newContext();
  const contributorContext = await browser.newContext();
  const companyPage = await companyContext.newPage();
  const contributorPage = await contributorContext.newPage();

  try {
    await companyPage.goto('/login?redirect=/company/tasks');
    await enterPreview(companyPage, 'company');
    await expect(companyPage).toHaveURL(/\/company\/tasks/);

    const title = `Cross Role Task ${Date.now()}`;
    await companyPage.getByLabel(/draft task title/i).fill(title);
    await companyPage.getByLabel(/instructions/i).fill('Complete the evaluation carefully.');
    await companyPage.getByLabel(/required skills/i).fill('TypeScript, Testing');
    await companyPage.getByRole('button', { name: /add draft task/i }).click();
    await expect(companyPage.getByText(title)).toBeVisible();

    const card = companyPage.locator('div.rounded-xl').filter({ hasText: title }).first();
    await card.getByRole('button', { name: /publish/i }).click();
    await expect(card.getByText(/^published$/i)).toBeVisible();

    await card.getByRole('button', { name: /assign contributor/i }).click();
    await card.getByRole('button', { name: /search/i }).click();
    const select = card.locator('select');
    await expect(select.locator('option')).not.toHaveCount(1);
    await select.selectOption({ index: 1 });
    await card.getByRole('button', { name: /^assign$/i }).click();
    await expect(companyPage.getByText(/contributor assigned/i)).toBeVisible();

    await contributorPage.goto('/login?redirect=/contributor/tasks');
    await enterPreview(contributorPage, 'contributor');
    await expect(contributorPage).toHaveURL(/\/contributor\/tasks/);
    await expect(contributorPage.getByText(title)).toBeVisible({ timeout: 15000 });
  } finally {
    await companyContext.close();
    await contributorContext.close();
  }
});
