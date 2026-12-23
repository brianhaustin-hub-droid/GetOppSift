// Browser checks against a deployed Cloudflare Worker with a synthetic Supabase user.
import { chromium } from '@playwright/test';

const SUPABASE_URL = process.env.SUPABASE_URL;
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const BASE = process.env.DEPLOYED_BASE_URL || 'https://oppsift-staging.brianm-haustin.workers.dev';

if (!SUPABASE_URL || !PUBLISHABLE || !SECRET) {
  console.error('Missing Supabase env values.');
  process.exit(2);
}

let userId = null;
let passed = 0;
function check(name, condition, detail = '') {
  if (!condition) {
    console.error(`FAIL ${name}${detail ? ` :: ${detail}` : ''}`);
    throw new Error(`Check failed: ${name}`);
  }
  passed += 1;
  console.log(`PASS ${name}`);
}

const email = `synthetic-browser-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.invalid`;
const password = `Syn-${Math.random().toString(36).slice(2, 12)}-9aA!`;

let browser;
try {
  const created = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: 'Synthetic Browser' } }),
  });
  const createdData = await created.json();
  if (!created.ok) throw new Error(`createUser failed ${created.status}: ${JSON.stringify(createdData)}`);
  userId = createdData.id;

  browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 900 },
    permissions: ['camera'],
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const failedResponses = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`${msg.text()} @ ${msg.location().url}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url()}`);
  });

  // Unauthenticated visitor is redirected to login.
  await page.goto('/contributor/verification');
  await page.waitForURL(/\/login/, { timeout: 20000 });
  check('unauthenticated visitor redirected to login on deployed Worker', /\/login/.test(page.url()));

  // Log in with the synthetic account.
  await page.getByLabel('Email Address').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: /^log in$/i }).click();
  await page.waitForURL(/\/contributor\//, { timeout: 30000 });
  check('synthetic contributor logged in on deployed Worker', /\/contributor\//.test(page.url()), page.url());

  // Verification Centre.
  await page.goto('/contributor/verification');
  await page.getByRole('heading', { name: 'Verification Centre', exact: true }).waitFor({ timeout: 20000 });
  await page.getByTestId('verification-identity-card').waitFor({ timeout: 20000 });
  check('Verification Centre heading visible', true);
  check('three separated cards present', (await page.getByTestId('verification-identity-card').count()) === 1 && (await page.getByTestId('verification-linkedin-card').count()) === 1 && (await page.getByTestId('verification-data-centre-card').count()) === 1);
  const bodyText = await page.locator('body').innerText();
  check('no legacy partner wording in Verification Centre', !/authorized verification partner|secure partner session|Verification partner:/i.test(bodyText));
  check('LinkedIn card contains brand logo SVG', (await page.getByTestId('verification-linkedin-card').locator('svg').count()) >= 1);

  // Identity verification route and wizard steps render.
  await page.goto('/contributor/verification/identity');
  await page.getByRole('heading', { name: 'Verify your identity' }).waitFor({ timeout: 20000 });
  check('Identity Verification intro visible', true);
  await page.getByRole('button', { name: /start verification|continue verification/i }).click();
  await page.getByRole('heading', { name: 'Consent before you continue' }).waitFor({ timeout: 15000 });
  check('consent step visible', true);
  const boxes = page.getByRole('checkbox');
  for (let i = 0; i < (await boxes.count()); i += 1) await boxes.nth(i).check();
  await page.getByRole('button', { name: /continue to country/i }).click();
  await page.getByRole('heading', { name: 'Select issuing country' }).waitFor({ timeout: 15000 });
  check('country step visible', true);

  // Data Centre canonical route + alias.
  await page.goto('/contributor/privacy/identity');
  await page.getByTestId('identity-data-centre').waitFor({ timeout: 20000 });
  check('Identity Data Centre loads at canonical route', /\/contributor\/privacy\/identity$/.test(page.url()));
  const dcText = await page.locator('body').innerText();
  check('Data Centre shows truthful sections', /Data Categories Held/i.test(dcText) && /Retention Status/i.test(dcText) && /Consent Records/i.test(dcText) && /Immediate Identity-Data Deletion/i.test(dcText));
  check('browser storage scan reports zero identity keys', /Browser storage scan: 0 identity document keys/i.test(dcText));
  await page.goto('/contributor/verification/data');
  await page.waitForURL(/\/contributor\/privacy\/identity$/, { timeout: 15000 });
  await page.getByTestId('identity-data-centre').waitFor({ timeout: 15000 });
  check('alias route redirects to canonical Data Centre', /\/contributor\/privacy\/identity$/.test(page.url()));

  // Browser refresh on canonical route keeps session and page.
  await page.reload();
  await page.getByTestId('identity-data-centre').waitFor({ timeout: 20000 });
  check('browser refresh keeps canonical Data Centre and authenticated session', /\/contributor\/privacy\/identity$/.test(page.url()));

  // LinkedIn route.
  await page.goto('/contributor/verification/linkedin');
  await page.getByRole('heading', { name: 'LinkedIn Profile Verification' }).waitFor({ timeout: 20000 });
  await page.getByText(/separate from government identity verification/i).first().waitFor({ timeout: 20000 });
  check('LinkedIn verification page visible', true);
  const liText = await page.locator('body').innerText();
  check('LinkedIn page states separation from identity', /separate from government identity verification/i.test(liText));

  // Responsive widths with no horizontal overflow.
  for (const width of [1440, 1280, 1024, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/contributor/verification', '/contributor/verification/identity', '/contributor/privacy/identity', '/contributor/verification/linkedin']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(`no horizontal overflow ${route} @ ${width}px`, overflow <= 1, `overflow=${overflow}`);
      const broken = await page.evaluate(() => Array.from(document.images).filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.getAttribute('src') || 'unknown'));
      check(`no broken images ${route} @ ${width}px`, broken.length === 0, broken.join(','));
    }
  }

  check('no console errors on deployed Worker pages', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no HTTP >=400 responses on deployed Worker pages', failedResponses.length === 0, failedResponses.join(' | '));

  console.log(`\nDeployed browser checks passed: ${passed}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (userId) {
    await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` },
    }).catch(() => {});
  }
}
