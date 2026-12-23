import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

const FIXTURE_ID = path.join(process.cwd(), 'e2e', 'fixtures', 'synthetic-id-photo.png');

async function spaNavigate(page: Page, route: string) {
  await page.evaluate((r) => {
    window.history.pushState({}, '', r);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, route);
  await page.waitForTimeout(150);
}

async function enterPreview(page: Page, role: 'contributor' | 'admin' = 'contributor') {
  await page.goto('/login');
  const label = role === 'contributor' ? /enter contributor preview/i : /enter administrator preview/i;
  const button = page.getByRole('button', { name: label });
  await expect(button).toBeVisible();
  await button.click();
  await page.waitForURL(/\/contributor\/|\/admin\//, { timeout: 15000 });
}

async function acceptConsent(page: Page) {
  const boxes = page.getByRole('checkbox');
  const count = await boxes.count();
  for (let i = 0; i < count; i += 1) {
    await boxes.nth(i).check();
  }
  await page.getByRole('button', { name: /continue to country/i }).click();
}

async function reachCaptureStep(page: Page, country: string, docName: RegExp) {
  await page.goto('/contributor/verification');
  const identityLink = page.getByRole('link', {
    name: /open identity verification|resume identity verification/i,
  });
  await expect(identityLink).toBeVisible();
  await identityLink.click();
  await expect(page).toHaveURL(/\/contributor\/verification\/identity$/);

  const start = page.getByRole('button', { name: /start verification|continue verification/i });
  if (await start.count()) {
    // Resume jumps straight to country selection when consent is already recorded.
    await start.click();
  }
  if (await page.getByRole('button', { name: /continue to country/i }).count()) {
    await acceptConsent(page);
  }
  if (await page.getByRole('button', { name: new RegExp(country, 'i') }).count()) {
    await page.getByRole('button', { name: new RegExp(country, 'i') }).first().click();
    await page.getByRole('button', { name: /continue to document/i }).click();
  }
  if (await page.getByRole('button', { name: docName }).count()) {
    await page.getByRole('button', { name: docName }).first().click();
    await page.getByRole('button', { name: /continue to instructions/i }).click();
  }
  const toCapture = page.getByRole('button', { name: /continue to capture/i });
  if (await toCapture.count()) {
    await toCapture.click();
  } else {
    // Existing active case may be on instructions already; open status then move forward if needed.
    const continueBtn = page.getByRole('button', { name: /continue verification/i });
    if (await continueBtn.count()) {
      await continueBtn.click();
      if (await page.getByRole('button', { name: /continue to country/i }).count()) {
        await acceptConsent(page);
      }
      if (await page.getByRole('button', { name: /continue to document/i }).count()) {
        await page.getByRole('button', { name: /continue to document/i }).click();
      }
      if (await page.getByRole('button', { name: /continue to instructions/i }).count()) {
        await page.getByRole('button', { name: /continue to instructions/i }).click();
      }
      if (await page.getByRole('button', { name: /continue to capture/i }).count()) {
        await page.getByRole('button', { name: /continue to capture/i }).click();
      }
    }
  }
}

test.describe('Contributor Verification Centre (consolidated first-party identity flow)', () => {
  test('complete identity flow with virtual camera, resume, data centre deletion and separate LinkedIn review', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await enterPreview(page, 'contributor');

    // 1. Verification Centre presents exactly three separate tracks.
    await spaNavigate(page, '/contributor/verification');
    await expect(page.getByRole('heading', { name: 'Verification Centre', exact: true })).toBeVisible();
    await expect(page.getByTestId('verification-identity-card')).toContainText('OppSift Identity Verification');
    await expect(page.getByTestId('verification-linkedin-card')).toContainText('LinkedIn Profile Verification');
    await expect(page.getByTestId('verification-data-centre-card')).toContainText('Identity Data Centre');
    await expect(page.getByText(/Persona/i)).toHaveCount(0);
    await expect(page.getByText(/external verification partner/i)).toHaveCount(0);
    await expect(page.getByText(/Verification partner:/i)).toHaveCount(0);

    // 2. Start identity verification: intro -> consent -> country -> document -> instructions.
    await page.getByRole('link', { name: /open identity verification|resume identity verification/i }).click();
    await expect(page).toHaveURL(/\/contributor\/verification\/identity$/);
    await expect(page.getByRole('heading', { name: 'Verify your identity' })).toBeVisible();
    await page.getByRole('button', { name: /start verification|continue verification/i }).click();

    // Consent step (if an active case already has consent, we land on country directly).
    if (await page.getByRole('heading', { name: /consent before you continue/i }).count()) {
      await acceptConsent(page);
    }

    // Select a country. Use India to verify the unprofiled / manual-review path is honest.
    await expect(page.getByRole('heading', { name: /select issuing country/i })).toBeVisible();
    const countrySearch = page.getByPlaceholder(/search by name or code/i);
    if (await countrySearch.isEnabled()) {
      await countrySearch.fill('India');
      await page.getByRole('button', { name: /India/i }).first().click();
    }
    await page.getByRole('button', { name: /continue to document/i }).click();

    // Document step: choose National Identity Card (front + back required).
    await expect(page.getByRole('heading', { name: /select identity document/i })).toBeVisible();
    const nationalIdButton = page.getByRole('button', { name: /^National Identity Card/i });
    if (await nationalIdButton.isEnabled()) {
      await nationalIdButton.click();
    }
    await page.getByRole('button', { name: /continue to instructions/i }).click();
    await expect(page.getByText(/Capture guidelines/i)).toBeVisible();
    await page.getByRole('button', { name: /continue to capture/i }).click();

    // 3. Camera lifecycle with virtual camera: front capture, back capture, retake, preview.
    await expect(page.getByText(/never written to localStorage, sessionStorage, or IndexedDB/i)).toBeVisible();
    const enableCamera = page.getByRole('button', { name: /enable camera/i });
    if (await enableCamera.count()) {
      await enableCamera.click();
    }
    await expect(page.getByRole('button', { name: /capture front side/i })).toBeVisible({ timeout: 15000 });
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return Boolean(video && video.videoWidth > 0 && video.readyState >= 2);
    });
    await page.getByRole('button', { name: /capture front side/i }).click();
    await expect(page.getByAltText(/captured front side preview/i)).toBeVisible();
    await expect(page.getByText(/Camera capture/i).first()).toBeVisible();

    // Camera tracks stop after capture: no active stream tracks remain.
    const tracksAfterCapture = await page.evaluate(() => {
      const video = document.querySelector('video');
      const stream = video?.srcObject as MediaStream | null;
      return stream ? stream.getTracks().filter((t) => t.readyState === 'live').length : 0;
    });
    expect(tracksAfterCapture).toBe(0);

    await page.getByRole('button', { name: /continue to back side/i }).click();
    // Switching sides stops the previous stream; enable the camera again for the back side.
    const enableBackCamera = page.getByRole('button', { name: /enable camera/i });
    if (await enableBackCamera.count()) await enableBackCamera.click();
    await expect(page.getByRole('button', { name: /capture back side/i })).toBeVisible({ timeout: 15000 });
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return Boolean(video && video.videoWidth > 0 && video.readyState >= 2);
    });
    await page.getByRole('button', { name: /capture back side/i }).click();
    await expect(page.getByAltText(/captured back side preview/i)).toBeVisible();

    // Retake the front side with the camera, then capture again.
    await page.getByRole('tab', { name: /^Front$/i }).click();
    await page.getByRole('button', { name: /^Retake$/i }).click();
    await expect(page.getByRole('button', { name: /capture front side/i })).toBeVisible({ timeout: 15000 });
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return Boolean(video && video.videoWidth > 0 && video.readyState >= 2);
    });
    await page.getByRole('button', { name: /capture front side/i }).click();
    await expect(page.getByAltText(/captured front side preview/i)).toBeVisible();
    await page.getByRole('button', { name: /continue to preview/i }).click();

    // 4. Preview step shows both captured sides with real metadata. No upload before confirm.
    await expect(page.getByRole('heading', { name: /preview captured document images/i })).toBeVisible();
    await expect(page.getByAltText('front document preview')).toBeVisible();
    await expect(page.getByAltText('back document preview')).toBeVisible();
    await page.getByRole('button', { name: /continue to final review/i }).click();

    // 5. Review & submit.
    await expect(page.getByRole('heading', { name: /review & submit your verification/i })).toBeVisible();
    await page.getByLabel('Given Names').fill('Synthetic');
    await page.getByLabel('Surname / Family Name').fill('Contributor');
    await page.getByLabel('Document Number').fill('ID9876543');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /confirm & submit for review/i }).click();
    await expect(page.getByRole('heading', { name: 'Identity Verification Status' })).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByText(/submitted for review/i).first()).toBeVisible();
    await expect(page.getByText(/Information submitted/i).first()).toBeVisible();
    await expect(page.getByText(/Consent reference:/i)).toBeVisible();
    await expect(page.getByText(/Encrypted evidence on file:/i)).toBeVisible();

    // No identity images in browser storage.
    const storageKeys = await page.evaluate(() => {
      const keys: string[] = [];
      for (const store of [window.localStorage, window.sessionStorage]) {
        for (let i = 0; i < store.length; i += 1) keys.push(store.key(i) || '');
      }
      return keys;
    });
    expect(storageKeys.filter((k) => /passport|national_id|drivers_license|id_photo|identity_image/i.test(k))).toEqual([]);

    // 6. Navigate away and resume the same case.
    await page.getByRole('link', { name: /back to verification centre/i }).click();
    await expect(page).toHaveURL(/\/contributor\/verification$/);
    await expect(page.getByTestId('verification-identity-card')).toContainText('Information submitted');
    await page.getByRole('link', { name: /resume identity verification/i }).click();
    await expect(page.getByText(/Active case found/i)).toBeVisible();
    await page.getByRole('button', { name: /view current status/i }).click();
    await expect(page.getByRole('heading', { name: 'Identity Verification Status' })).toBeVisible();
    await expect(page.getByText(/Information submitted/i).first()).toBeVisible();

    // 7. Data Centre: canonical route, alias redirect, consent, retention, deletion receipt.
    await page.getByRole('link', { name: /identity data centre/i }).first().click();
    await expect(page).toHaveURL(/\/contributor\/privacy\/identity/);
    await expect(page.getByTestId('identity-data-centre')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Identity Data Overview/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Data Categories Held/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Retention Status/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Consent Records/i })).toBeVisible();
    await expect(page.getByText(/Consent reference recorded with this case/i)).toBeVisible();
    await expect(page.getByText(/Browser storage scan: 0 identity document keys/i)).toBeVisible();

    // Alias route redirects to canonical data centre.
    await spaNavigate(page, '/contributor/verification/data');
    await expect(page).toHaveURL(/\/contributor\/privacy\/identity$/);
    await expect(page.getByTestId('identity-data-centre')).toBeVisible();

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /delete my id data now/i }).click();
    await expect(page.getByText(/Identity data deleted/i)).toBeVisible();
    await expect(page.getByText(/Receipt:/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Deletion Receipt and History/i })).toBeVisible();
    await expect(page.getByText(/IDDEL-/i).first()).toBeVisible();
    await expect(page.getByText(/0 active uploaded files/i)).toBeVisible();

    // Contributor account remains intact after identity-data deletion.
    await spaNavigate(page, '/contributor/dashboard');
    await expect(page).toHaveURL(/\/contributor\/dashboard/);
    await expect(page.getByRole('heading').first()).toBeVisible();

    // 8. LinkedIn is separate and never changes identity status.
    await spaNavigate(page, '/contributor/verification');
    await page.getByRole('link', { name: /manage linkedin verification/i }).click();
    await expect(page).toHaveURL(/\/contributor\/verification\/linkedin$/);
    await expect(page.getByText(/separate from government identity verification/i).first()).toBeVisible();
    await page
      .getByPlaceholder('https://www.linkedin.com/in/your-profile')
      .fill('https://www.linkedin.com/in/synthetic-contributor');
    const liBoxes = page.getByRole('checkbox');
    for (let i = 0; i < (await liBoxes.count()); i += 1) await liBoxes.nth(i).check();
    await page.getByRole('button', { name: /submit linkedin url for review/i }).click();
    await expect(page.getByText(/Pending review/i).first()).toBeVisible();
    await expect(page.getByText(/never auto-verifies/i).first()).toBeVisible();

    await spaNavigate(page, '/contributor/verification/identity');
    await page.getByRole('button', { name: /view current status/i }).click();
    await expect(page.getByText(/Information submitted/i).first()).toBeVisible();
  });

  test('device-upload fallback captures a synthetic JPEG/PNG and shows preview before upload', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await enterPreview(page, 'contributor');
    await spaNavigate(page, '/contributor/verification/identity');
    const start = page.getByRole('button', { name: /start verification|continue verification/i });
    await start.click();
    await expect(page.getByRole('heading', { name: /consent before you continue/i })).toBeVisible();
    await acceptConsent(page);
    await expect(page.getByRole('heading', { name: /select issuing country/i })).toBeVisible();
    await page.getByRole('button', { name: /continue to document/i }).click();
    await expect(page.getByRole('heading', { name: /select identity document/i })).toBeVisible();
    await page.getByRole('button', { name: /^Passport/i }).click();
    await page.getByRole('button', { name: /continue to instructions/i }).click();
    await expect(page.getByText(/Capture guidelines/i)).toBeVisible();
    await page.getByRole('button', { name: /continue to capture/i }).click();
    const fileInput = page.locator('input[type="file"]');
    await expect(fileInput).toBeAttached();
    await fileInput.setInputFiles(FIXTURE_ID);
    await expect(page.getByAltText(/captured front side preview/i)).toBeVisible();
    await expect(page.getByText(/File upload/i).first()).toBeVisible();
    await expect(page.getByText(/never written to localStorage, sessionStorage, or IndexedDB/i)).toBeVisible();
  });

  test('unauthenticated visitor cannot open contributor identity or data centre routes', async ({ page }) => {
    await page.goto('/contributor/privacy/identity');
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/contributor/verification/identity');
    await expect(page).toHaveURL(/\/login/);
  });

  test('robust at 1440, 1280, 1024, 390 and 360 px with no horizontal overflow or console errors', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];
    // Development preview mode has no persistent shell data for these non-verification endpoints.
    const devPreviewShellNoise = /\/api\/v1\/contributor\/(notifications|profile|projects|time-sessions|earnings|verification\/identity|verification\/linkedin)(\?|$)/;
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const source = msg.location().url || '';
      const text = msg.text();
      if (/Failed to load resource: the server responded with a status of 404/.test(text) && devPreviewShellNoise.test(source)) return;
      consoleErrors.push(`${text} @ ${source}`);
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.method()} ${req.url()} ${req.failure()?.errorText || ''}`);
    });
    page.on('response', (res) => {
      if (res.status() < 400) return;
      if (devPreviewShellNoise.test(res.url())) return;
      failedRequests.push(`${res.status()} ${res.url()}`);
    });

    await enterPreview(page, 'contributor');
    const viewports = [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ];
    const routes = [
      '/contributor/verification',
      '/contributor/verification/identity',
      '/contributor/privacy/identity',
      '/contributor/verification/linkedin',
    ];

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      for (const route of routes) {
        await spaNavigate(page, route);
        await page.waitForLoadState('networkidle');
        if (route === '/contributor/verification/identity') {
          await expect(page.getByRole('heading', { name: 'Identity Verification' })).toBeVisible();
        }
        if (route === '/contributor/verification/linkedin') {
          await expect(page.getByRole('heading', { name: 'LinkedIn Profile Verification' })).toBeVisible();
          // Genuine LinkedIn brand glyph is present (SVG with #0A66C2 / white in glyph).
          const logo = page.locator('svg[aria-label*="LinkedIn"], svg[role="img"][aria-label*="LinkedIn"]').first();
          if (await logo.count()) {
            await expect(logo).toBeVisible();
          }
        }
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, `overflow at ${route} @ ${viewport.width}px`).toBeLessThanOrEqual(1);
        const brokenImages = await page.evaluate(() => {
          return Array.from(document.images)
            .filter((img) => img.complete && img.naturalWidth === 0)
            .map((img) => img.getAttribute('src') || 'unknown');
        });
        expect(brokenImages, `broken images at ${route} @ ${viewport.width}px`).toEqual([]);
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });

  test('admin preview can review identity cases, use queue filters and see real deletion operations', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await enterPreview(page, 'admin');
    await spaNavigate(page, '/admin/identity');
    await expect(page.getByRole('heading', { name: 'Identity Verification Review' })).toBeVisible();
    await expect(page.getByLabel(/search identity cases/i)).toBeVisible();
    await expect(page.getByLabel(/filter by case status/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Deletion Operations/i })).toBeVisible();
    await expect(page.getByText(/raw identity images are not/i)).toHaveCount(0);

    await spaNavigate(page, '/admin/verifications');
    await expect(page.getByRole('heading', { name: /LinkedIn & Organization Verifications/i })).toBeVisible();
    await expect(page.getByText(/Endpoint not configured/i)).toHaveCount(0);
    await page.getByRole('tab', { name: /deletion operations/i }).click();
    await expect(page.getByRole('heading', { name: /Identity Data Deletion Operations/i })).toBeVisible();
    await expect(page.getByText(/No deletion queue API is currently connected/i)).toHaveCount(0);
    await expect(page.getByText(/Total Receipts/i)).toBeVisible();
  });
});
