import { test, expect, type Page } from '@playwright/test';

async function enterPreview(page: Page, role: 'contributor' | 'admin' = 'contributor') {
  await page.goto('/login');
  const label = role === 'contributor' ? /enter contributor preview/i : /enter administrator preview/i;
  const button = page.getByRole('button', { name: label });
  await expect(button).toBeVisible();
  await button.click();
  await page.waitForURL(/\/contributor\/|\/admin\//, { timeout: 15000 });
}

async function spaNavigate(page: Page, route: string) {
  await page.evaluate((r) => {
    window.history.pushState({}, '', r);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, route);
  await page.waitForTimeout(150);
}

test.describe('Contributor Verification Centre smoke', () => {
  test('verification centre, identity, data centre and LinkedIn routes render', async ({ page }) => {
    await enterPreview(page, 'contributor');

    await spaNavigate(page, '/contributor/verification');
    await expect(page.getByRole('heading', { name: 'Verification Centre', exact: true })).toBeVisible();
    await expect(page.getByTestId('verification-identity-card')).toContainText('OppSift Identity Verification');
    await expect(page.getByTestId('verification-linkedin-card')).toContainText('LinkedIn Profile Verification');
    await expect(page.getByTestId('verification-data-centre-card')).toContainText('Identity Data Centre');
    await expect(page.getByText(/Persona/i)).toHaveCount(0);

    await spaNavigate(page, '/contributor/verification/identity');
    await expect(page).toHaveURL(/\/contributor\/verification\/identity$/);
    await expect(page.getByRole('heading', { name: 'Verify once. Work with confidence.' })).toBeVisible();

    await spaNavigate(page, '/contributor/verification');
    await spaNavigate(page, '/contributor/privacy/identity');
    await expect(page).toHaveURL(/\/contributor\/privacy\/identity/);
    await expect(page.getByTestId('identity-data-centre')).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('heading', { name: /Identity information and privacy/i })).toBeVisible();


    await spaNavigate(page, '/contributor/verification');
    await spaNavigate(page, '/contributor/verification/linkedin');
    await expect(page).toHaveURL(/\/contributor\/verification\/linkedin$/);
    await expect(page.getByRole('heading', { name: 'Connect your LinkedIn profile' })).toBeVisible();
    await expect(page.getByText(/separate from government identity verification/i).first()).toBeVisible();
  });
});
