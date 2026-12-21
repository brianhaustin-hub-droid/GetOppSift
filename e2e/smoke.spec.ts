import { test, expect } from '@playwright/test';

test('login page renders', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: /log in/i })).toBeVisible();
});

test('company workspace route redirects unauthenticated users to login', async ({ page }) => {
  await page.goto('/company/tasks');
  await expect(page).toHaveURL(/login/);
});