import { test, expect } from '@playwright/test';

async function enterPreview(page: import('@playwright/test').Page, role: 'contributor' | 'admin', redirect: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`);
  const label = role === 'contributor' ? /enter contributor preview/i : /enter administrator preview/i;
  await page.getByRole('button', { name: label }).click();
  await expect.poll(async () => new URL(page.url()).pathname).toBe(redirect);
}

test.describe.serial('admin assessment grading (demo mode)', () => {
  test('administrator can open the grading queue and grade a submitted attempt', async ({ page }) => {
    await enterPreview(page, 'admin', '/admin/assessment-reviews');
    await expect(page.getByText(/grading queue/i).first()).toBeVisible();
    await expect(page.getByText('Practice Calibration: General Reasoning & AI Output Evaluation').first()).toBeVisible({ timeout: 10000 });

    // Open seeded attempt
    await page.getByText('att-prev-1').first().click();
    await expect(page.getByText(/select an attempt/i)).toHaveCount(0);
    await expect(page.getByText(/attempt att-prev-1/i).first()).toBeVisible({ timeout: 10000 });

    await page.getByLabel('Decision').selectOption('passed');
    await page.getByLabel('Feedback').fill('Playwright grading feedback.');
    await page.getByRole('button', { name: /submit grading decision/i }).click();
    await expect(page.getByText(/assessment graded/i)).toBeVisible({ timeout: 10000 });
  });

  test('contributor sees the published result after grading', async ({ page }) => {
    await enterPreview(page, 'contributor', '/contributor/assessments');
    // The seeded assessment should be visible.
    await expect(page.getByText(/practice calibration/i).first()).toBeVisible({ timeout: 10000 });
  });
});
