import { test, expect } from '@playwright/test';

async function enterPreview(page: import('@playwright/test').Page, role: 'contributor' | 'admin', redirect: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`);
  const label = role === 'contributor' ? /enter contributor preview/i : /enter administrator preview/i;
  await page.getByRole('button', { name: label }).click();
  await expect.poll(async () => new URL(page.url()).pathname).toBe(redirect);
}

test.describe('admin assessment question bank (demo mode)', () => {
  test('administrator can add a question to the bank', async ({ page }) => {
    await enterPreview(page, 'admin', '/admin/question-bank');
    const prompt = `Playwright question ${Date.now()}`;
    await page.getByPlaceholder(/write a clear calibration prompt/i).fill(prompt);
    await page.getByRole('button', { name: /save question/i }).click();
    await expect(page.getByText(prompt)).toBeVisible({ timeout: 10000 });
  });
});
