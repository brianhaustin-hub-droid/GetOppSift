// Production release validation through real browsers and isolated test accounts.
// Usage: node scripts/release-validation-browser.mjs
// Requires env: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY,
// SUPABASE_ACCESS_TOKEN, and (optional) RELEASE_BASE_URL.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.RELEASE_BASE_URL || 'https://getoppsift.com';
const SUPABASE_URL = process.env.SUPABASE_URL;
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const RUN = `release-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const PASSWORD = 'Release-Validation!2026x';

if (!SUPABASE_URL || !PUBLISHABLE || !SECRET) {
  console.error('Missing Supabase env values.');
  process.exit(2);
}

const SHOTS = path.join(process.cwd(), 'docs', 'audit', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = { run: RUN, base: BASE, startedAt: new Date().toISOString(), checks: [], screenshots: [], created: {}, failures: [], consoleErrors: [], failedResponses: [] };
const created = results.created;
const state = { contributor: null, company: null, admin: null };
let browser;

function record(name, ok, detail = '') {
  results.checks.push({ name, ok, detail: String(detail || '').slice(0, 800) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` :: ${String(detail).slice(0, 300)}` : ''}`);
  if (!ok) results.failures.push({ name, detail: String(detail || '').slice(0, 800) });
}

async function step(name, fn) {
  try {
    const value = await fn();
    record(name, true, typeof value === 'string' ? value : '');
    return value;
  } catch (error) {
    record(name, false, error instanceof Error ? error.message : String(error));
    return null;
  }
}

async function api(token, method, apiPath, body) {
  const res = await fetch(`${BASE}${apiPath}`, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: res.status, ok: res.ok, json, text };
}

async function serviceRest(method, restPath, body, extraHeaders = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${restPath}`, {
    method,
    headers: {
      apikey: SECRET,
      Authorization: `Bearer ${SECRET}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...extraHeaders,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!res.ok) throw new Error(`Supabase REST ${method} ${restPath} -> ${res.status} ${text.slice(0, 300)}`);
  return json;
}

async function createAuthUser(label) {
  const email = `${RUN}-${label}@oppsift.invalid`;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: `Release ${label}` } }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`createUser ${label} failed ${res.status}: ${JSON.stringify(json).slice(0, 300)}`);
  return { id: json.id, email };
}

async function tokenFor(email) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`signIn ${email} failed ${res.status}: ${JSON.stringify(json).slice(0, 200)}`);
  return json.access_token;
}

async function loginBrowser(context, email) {
  const page = await context.newPage();
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email Address').fill(email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.getByRole('button', { name: /^log in$/i }).click();
  await page.waitForURL(/\/contributor\/|\/company\/|\/admin\//, { timeout: 35000 });
  await page.waitForTimeout(4500);
  return page;
}

function attachErrorCapture(page, label) {
  page.on('pageerror', (err) => results.consoleErrors.push(`${label}: ${String(err).slice(0, 300)}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Browser auth/Supabase network noise is recorded only if it signals an app failure.
      if (!/favicon|Download the React DevTools/i.test(text)) results.consoleErrors.push(`${label}: ${text.slice(0, 300)}`);
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) results.failedResponses.push(`${label}: ${res.status()} ${res.url().replace(BASE, '')}`);
  });
}

async function shot(page, name) {
  const safe = name.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
  const file = path.join(SHOTS, `${safe}.png`);
  await page.screenshot({ path: file, fullPage: false }).catch(() => undefined);
  results.screenshots.push(path.relative(process.cwd(), file));
}

async function checkPage(page, label, route, expectText, opts = {}) {
  const res = await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (opts.waitLoaded !== false) {
    await page.waitForFunction(() => {
      const t = document.body?.innerText || '';
      return t.length > 120 && !/Checking (organization )?session|Loading [^\n.]+\.\.\.|Preparing onboarding/i.test(t);
    }, null, { timeout: 30000 }).catch(() => undefined);
  }
  await page.waitForTimeout(opts.wait ?? 600);
  const status = res ? res.status() : 0;
  const body = await page.locator('body').innerText().catch(() => '');
  const okStatus = status > 0 && status < 400;
  const okText = expectText ? expectText.test(body) : body.length > 50;
  if (opts.screenshot) await shot(page, `${label}-${opts.viewport || 'desktop'}`);
  if (!okText) {
    results.failures.push({ name: `${label} content`, detail: `route=${route} body=${body.replace(/\s+/g, ' ').slice(0, 300)}` });
  }
  return { status, ok: okStatus && okText, body, snippet: body.replace(/\s+/g, ' ').slice(0, 180) };
}

async function pgQuery(sql) {
  if (!ACCESS_TOKEN) throw new Error('SUPABASE_ACCESS_TOKEN required for SQL cleanup');
  const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`SQL ${res.status}: ${text.slice(0, 400)}`);
  return text;
}

function sqlLit(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function main() {
  // ---- Isolated accounts -------------------------------------------------
  state.contributor = await createAuthUser('contributor');
  state.company = await createAuthUser('company');
  state.admin = await createAuthUser('admin');
  created.users = [state.contributor.id, state.company.id, state.admin.id];
  created.emails = { contributor: state.contributor.email, company: state.company.email, admin: state.admin.email };

  await serviceRest('POST', 'user_roles', { user_id: state.admin.id, role: 'admin' });
  const contributorToken = await tokenFor(state.contributor.email);
  const companyToken = await tokenFor(state.company.email);
  const adminToken = await tokenFor(state.admin.email);

  // Seed contributor profile so browser checks can verify persisted profile data.
  const profilePut = await api(contributorToken, 'PUT', '/api/v1/contributor/profile', {
    displayName: 'Release Contributor',
    headline: 'Release validation contributor',
    countryCode: 'GB',
    timezone: 'UTC',
    preferredLanguage: 'English',
  });
  if (profilePut.ok) {
    await serviceRest('PATCH', `contributor_profiles?user_id=eq.${state.contributor.id}`, {
      slug: `release-contributor-${RUN}`,
      visibility: 'public',
      allow_company_enquiries: true,
    });
  }
  record('contributor profile persisted via API', profilePut.ok, `status=${profilePut.status}`);

  // Provision test company organization and complete onboarding.
  const provision = await api(companyToken, 'POST', '/api/v1/companies/provision', {
    organizationName: `Release Validation Org ${RUN}`,
    country: 'United Kingdom',
  });
  record('company provisioned', provision.ok || provision.status === 201, `status=${provision.status}`);
  const orgId = provision.json?.organization?.id || provision.json?.organizationId || null;
  created.organizationId = orgId;
  const companyToken2 = await tokenFor(state.company.email);
  const onboarding = await api(companyToken2, 'PUT', '/api/v1/companies/onboarding', {
    name: `Release Validation Org ${RUN}`,
    industry: 'Artificial Intelligence',
    website: 'https://example.invalid/release-validation',
    country: 'United Kingdom',
    timezone: 'UTC',
    billingCurrency: 'USD',
    billingContactEmail: state.company.email,
    primaryRepresentative: 'Release Company Owner',
    onboardingStep: 10,
    onboardingCompleted: true,
    confidentialityAccepted: true,
  });
  record('company onboarding completed via API', onboarding.ok, `status=${onboarding.status} ${onboarding.text.slice(0, 160)}`);

  // Create one controlled opportunity via admin CSV import.
  const slug = `release-opp-${Date.now()}`;
  const csvHeader = 'title,slug,category,compensationModel,rateMin,rateMax,currency,eligibleCountries,skills,description';
  const csvRow = `Release Validation Opportunity,${slug},AI Response Evaluation,hourly,25,35,USD,Global (Remote),English|Analysis,Controlled release validation opportunity description.`;
  const csvImport = await api(adminToken, 'POST', '/api/v1/admin/opportunities/import-csv', {
    csvText: `${csvHeader}\n${csvRow}`,
    publishImmediately: true,
    dryRun: false,
  });
  record('admin opportunity import accepted', csvImport.ok, `status=${csvImport.status} ${csvImport.text.slice(0, 160)}`);
  const opps = await api(null, 'GET', '/api/opportunities?page=1&pageSize=100');
  const createdOpp = (opps.json?.items || []).find((o) => o.slug === slug) || null;
  created.opportunityId = createdOpp?.id || null;
  record('imported opportunity visible on public API', Boolean(createdOpp), `slug=${slug}`);

  // Company project, invitation, and contributor invitation lifecycle.
  const projectCreate = await api(companyToken2, 'POST', '/api/v1/companies/projects', {
    title: `Release Validation Project ${RUN}`,
    shortDescription: 'Controlled release validation project for lifecycle verification.',
    workflowType: 'AI workflow',
    domains: ['Artificial Intelligence'],
    requiredSkills: ['TypeScript'],
    requiredLanguages: ['English'],
    eligibleCountries: ['Global (Remote)'],
    experienceLevel: 'intermediate',
    identityVerificationRequired: true,
    linkedInVerificationRequired: false,
    assessmentRequired: false,
    dataTypes: ['Text'],
    targetContributorCount: 2,
    visibility: 'invite_only',
    startDate: '2027-01-05',
    endDate: '2027-03-01',
    expectedWeeklyHours: 5,
    milestones: [],
    compensationModel: 'hourly',
    rateAmount: 30,
    currency: 'USD',
    estimatedTaskCount: 2,
    estimatedHoursTotal: 2,
    qualityMode: 'single_review',
    samplingPercentage: 25,
    rubricCriteria: ['Accuracy'],
    confidentialityAgreed: true,
    ipTermsAgreed: true,
    submitAction: 'draft',
  });
  const projectId = projectCreate.json?.project?.id || null;
  created.projectId = projectId;
  record('company project created via API', projectCreate.ok && Boolean(projectId), `status=${projectCreate.status} id=${projectId}`);
  if (projectId) {
    const submitted = await api(companyToken2, 'PATCH', `/api/v1/companies/projects/${projectId}`, { status: 'submitted' });
    record('company project submitted for review', submitted.ok, `status=${submitted.status}`);
    const teamInvite = await api(companyToken2, 'POST', '/api/v1/companies/team/invitations', {
      email: state.company.email,
      role: 'viewer',
    });
    record('company team invitation created', teamInvite.ok, `status=${teamInvite.status}`);
    const projectInvite = await api(companyToken2, 'POST', '/api/v1/companies/invitations', {
      projectId,
      contributorUid: state.contributor.id,
      message: 'Controlled release validation invitation for the test contributor.',
    });
    const inviteId = projectInvite.json?.invitation?.id || null;
    created.invitationId = inviteId;
    record('company contributor invitation created', projectInvite.ok && Boolean(inviteId), `status=${projectInvite.status}`);
    if (inviteId) {
      const contributorInvites = await api(contributorToken, 'GET', '/api/v1/contributor/invitations');
      record('contributor sees project invitation', contributorInvites.ok && (contributorInvites.json?.invitations || []).some((i) => i.id === inviteId), `status=${contributorInvites.status}`);
      const accepted = await api(contributorToken, 'POST', `/api/v1/contributor/invitations/${inviteId}/respond`, { action: 'accept' });
      record('contributor accepts project invitation', accepted.ok, `status=${accepted.status}`);
    }
  }

  // Contributor applies to the controlled opportunity.
  if (createdOpp?.id) {
    const apply = await api(contributorToken, 'POST', `/api/v1/contributor/opportunities/${createdOpp.id}/applications`, { coverNote: 'Controlled release validation application.' });
    record('contributor opportunity application persisted', apply.ok || apply.status === 201, `status=${apply.status}`);
    const apps = await api(contributorToken, 'GET', '/api/v1/contributor/opportunity-applications');
    record('contributor application listed', apps.ok && (apps.json?.applications || []).some((a) => a.opportunityId === createdOpp.id), `status=${apps.status}`);
  }

  // ---- Browser -----------------------------------------------------------
  browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });

  // Public pages at all target widths.
  const publicRoutes = [
    ['home', '/', /Human Intelligence|Better AI/i],
    ['platform', '/platform', /Platform|OppSift/i],
    ['for-contributors', '/for-contributors', /contributor|Contributor/i],
    ['for-companies', '/for-companies', /compan|Compan/i],
    ['opportunities', '/opportunities', /Opportunit/i],
    ['contact', '/contact', /Contact/i],
    ['privacy', '/privacy', /Privacy/i],
    ['terms', '/terms', /Terms/i],
    ['login', '/login', /Log in/i],
    ['register', '/register', /Register|Create|Get Started/i],
    ['register-contributor', '/register/contributor', /Contributor|Create/i],
    ['register-company', '/register/company', /Compan|Create/i],
    ['forgot-password', '/forgot-password', /password|Password/i],
    ['verify-email', '/verify-email', /verif|Verif/i],
  ];
  const widths = [1440, 1280, 768, 390, 360];
  const publicCtx = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
  const publicPage = await publicCtx.newPage();
  attachErrorCapture(publicPage, 'public');
  for (const width of widths) {
    await publicPage.setViewportSize({ width, height: width <= 390 ? 844 : width <= 768 ? 1024 : 900 });
    for (const [label, route, pattern] of publicRoutes) {
      const result = await checkPage(publicPage, `public ${label}`, route, pattern, {
        wait: 500,
        waitLoaded: false,
        screenshot: (width === 1440 || width === 390) && ['home', 'platform', 'opportunities', 'contact', 'login', 'register', 'privacy', 'terms'].includes(label),
        viewport: width === 1440 ? 'desktop' : width === 390 ? 'mobile' : String(width),
      });
      const overflow = await publicPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => 999);
      const broken = await publicPage.evaluate(() => Array.from(document.images).filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.getAttribute('src') || 'unknown')).catch(() => ['eval-failed']);
      const ok = result.ok && overflow <= 1 && broken.length === 0;
      if (!ok || !result.ok) {
        record(`public ${label} @ ${width}px`, false, `route=${route} status=${result.status} overflow=${overflow} broken=${broken.join(',')}`);
      }
    }
  }
  record('public routes responsive (14 routes × 5 widths)', results.failures.filter((f) => /public .* @ \d+px/.test(f.name)).length === 0);

  // Public content checks: no obvious placeholders, legal/contact/sitemap metadata via curl-style checks.
  const homeRes = await api(null, 'GET', '/');
  record('homepage HTML served', homeRes.status === 200, `status=${homeRes.status}`);
  const brandText = await publicPage.goto('/', { waitUntil: 'domcontentloaded' }).then(() => publicPage.locator('body').innerText());
  record('public copy has no obvious unfinished placeholders', !/lorem ipsum|coming soon|placeholder text|TODO:/i.test(brandText), '');
  await publicCtx.close();

  // Contributor browser journey.
  const contributorCtx = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 }, permissions: ['camera'] });
  const contributorPage = await loginBrowser(contributorCtx, state.contributor.email);
  attachErrorCapture(contributorPage, 'contributor');
  const contributorRoutes = [
    ['contributor onboarding', '/contributor/onboarding', /onboarding|Onboarding/i],
    ['contributor profile', '/contributor/profile', /profile|Profile/i],
    ['contributor opportunities', '/contributor/opportunities', /Opportunit/i],
    ['contributor tasks', '/contributor/tasks', /Task|task/i],
    ['contributor submissions', '/contributor/submissions', /Submission|submission/i],
    ['contributor notifications', '/contributor/notifications', /Notification|notification/i],
    ['contributor settings', '/contributor/settings', /Settings|settings|Account/i],
    ['contributor verification', '/contributor/verification', /Verification|verification/i],
    ['contributor identity privacy', '/contributor/privacy/identity', /Identity Data|Data Overview|Identity/i],
  ];
  for (const [label, route, pattern] of contributorRoutes) {
    const r = await checkPage(contributorPage, label, route, pattern, { screenshot: ['contributor verification', 'contributor profile', 'contributor settings'].includes(label), viewport: 'desktop' });
    record(`${label} page loads`, r.ok, `route=${route} status=${r.status} body=${r.snippet}`);
  }
  // Verify profile data persisted and shown in browser.
  const profileShown = await contributorPage.goto('/contributor/profile', { waitUntil: 'domcontentloaded' }).then(async () => {
    await contributorPage.waitForFunction(() => (document.body?.innerText || '').includes('Release validation contributor'), null, { timeout: 25000 }).catch(() => undefined);
    return (await contributorPage.locator('body').innerText()).includes('Release validation contributor');
  });
  record('persisted contributor profile shown in browser', profileShown, 'headline=Release validation contributor');

  // Identity verification wizard via real camera path.
  await step('contributor identity wizard with camera capture and submit', async () => {
    await contributorPage.goto('/contributor/verification/identity', { waitUntil: 'domcontentloaded' });
    await contributorPage.getByRole('button', { name: /Continue to document selection/i }).waitFor({ timeout: 45000 });
    await contributorPage.getByRole('button', { name: /Continue to document selection/i }).click();
    await contributorPage.getByRole('heading', { name: /Choose your document/i }).waitFor({ timeout: 15000 });
    await contributorPage.locator('select').selectOption('GB');
    await contributorPage.getByRole('button', { name: /^Continue$/ }).click();
    await contributorPage.getByRole('heading', { name: /Capture your document/i }).waitFor({ timeout: 15000 });
    await contributorPage.getByRole('button', { name: /Enable camera/i }).click();
    await contributorPage.getByRole('button', { name: /Capture front side/i }).waitFor({ timeout: 20000 });
    await contributorPage.waitForFunction(() => {
      const v = document.querySelector('video');
      return Boolean(v && v.videoWidth > 0 && v.readyState >= 2);
    }, null, { timeout: 20000 });
    await contributorPage.getByRole('button', { name: /Capture front side/i }).click();
    await contributorPage.getByRole('button', { name: /Continue to back side/i }).waitFor({ timeout: 15000 });
    await shot(contributorPage, 'contributor-identity-capture-front-desktop');
    await contributorPage.getByRole('button', { name: /Continue to back side/i }).click();
    await contributorPage.getByRole('heading', { name: /Capture the reverse side/i }).waitFor({ timeout: 15000 });
    await contributorPage.getByRole('button', { name: /Enable camera/i }).click();
    await contributorPage.getByRole('button', { name: /Capture back side/i }).waitFor({ timeout: 20000 });
    await contributorPage.waitForFunction(() => {
      const v = document.querySelector('video');
      return Boolean(v && v.videoWidth > 0 && v.readyState >= 2);
    }, null, { timeout: 20000 });
    await contributorPage.getByRole('button', { name: /Capture back side/i }).click();
    await contributorPage.getByRole('button', { name: /Review document images/i }).waitFor({ timeout: 15000 });
    await contributorPage.getByRole('button', { name: /Review document images/i }).click();
    await contributorPage.getByRole('heading', { name: /Review your captures/i }).waitFor({ timeout: 15000 });
    await contributorPage.getByRole('button', { name: /Confirm images and continue/i }).click();
    await contributorPage.getByRole('heading', { name: /Confirm the details/i }).waitFor({ timeout: 15000 });
    await contributorPage.getByPlaceholder('Full legal name').fill('Release Contributor');
    await contributorPage.getByPlaceholder('Enter document number').fill('ID9876543');
    await contributorPage.getByRole('button', { name: /Save and continue/i }).click();
    await contributorPage.getByRole('heading', { name: /Review and submit your verification/i }).waitFor({ timeout: 15000 });
    await contributorPage.getByRole('checkbox').check();
    await contributorPage.getByRole('button', { name: /Submit verification/i }).click();
    await contributorPage.waitForFunction(() => /Verification status|Identity verification approved|Additional review required|Your identity has been verified/i.test(document.body?.innerText || ''), null, { timeout: 45000 });
    let caseRow = null;
    for (let i = 0; i < 20; i += 1) {
      const caseRes = await api(contributorToken, 'GET', '/api/v1/contributor/verification/identity/case');
      caseRow = caseRes.json?.case;
      if (caseRow?.submissionCount === 1 && caseRow?.submittedAt) break;
      await contributorPage.waitForTimeout(1000);
    }
    if (!caseRow || caseRow.submissionCount !== 1 || !caseRow.submittedAt) {
      throw new Error(`Persisted case mismatch: ${JSON.stringify(caseRow).slice(0, 300)}`);
    }
    created.caseId = caseRow.id;
    await shot(contributorPage, 'contributor-identity-submitted-desktop');
    return `case=${caseRow.id} status=${caseRow.status} submissionCount=${caseRow.submissionCount}`;
  });

  // Unauthorized checks for contributor.
  const contribAdminDenied = await api(contributorToken, 'GET', '/api/v1/admin/companies');
  record('contributor denied admin API', contribAdminDenied.status === 403, `status=${contribAdminDenied.status}`);
  await contributorPage.goto('/admin/identity', { waitUntil: 'domcontentloaded' }).catch(() => null);
  await contributorPage.waitForTimeout(4500);
  const contribAdminBody = await contributorPage.locator('body').innerText().catch(() => '');
  const adminDeniedShown = /not authorized|access denied|forbidden|do not have|permission|sign in|log in/i.test(contribAdminBody) || /\/login/.test(contributorPage.url());
  record('contributor cannot access admin page', adminDeniedShown && !/Review identity case|Admin Overview/i.test(contribAdminBody), `url=${contributorPage.url()} body=${contribAdminBody.replace(/\s+/g, ' ').slice(0, 160)}`);

  // Admin browser journey + complete identity resolution workflow on the isolated case.
  const adminCtx = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
  const adminPage = await loginBrowser(adminCtx, state.admin.email);
  attachErrorCapture(adminPage, 'admin');
  const adminRoutes = [
    ['admin dashboard', '/admin/dashboard', /Admin|admin|Overview|Dashboard/i],
    ['admin identity queue', '/admin/identity', /Identity|identity/i],
    ['admin contributors', '/admin/contributors', /Contributor|contributor/i],
    ['admin companies', '/admin/companies', /Compan|compan/i],
    ['admin support', '/admin/support', /Support|support|Ticket/i],
    ['admin audit logs', '/admin/audit-logs', /Audit|audit/i],
  ];
  for (const [label, route, pattern] of adminRoutes) {
    const r = await checkPage(adminPage, label, route, pattern, { screenshot: label === 'admin identity queue', viewport: 'desktop' });
    record(`${label} page loads`, r.ok, `route=${route} status=${r.status} body=${r.snippet}`);
  }
  if (created.caseId) {
    await step('admin case review page shows history and SLA eligibility', async () => {
      await adminPage.goto(`/admin/identity/${created.caseId}`, { waitUntil: 'domcontentloaded' });
      await adminPage.getByRole('heading', { name: /Review identity case/i }).waitFor({ timeout: 45000 });
      await adminPage.waitForFunction(() => /Automated SLA processing/i.test(document.body?.innerText || ''), null, { timeout: 30000 }).catch(() => undefined);
      await adminPage.waitForTimeout(500);
      const text = await adminPage.locator('body').innerText();
      if (!/Case history/i.test(text)) throw new Error('Case history section missing');
      if (!/Automated SLA processing/i.test(text)) throw new Error(`SLA section missing: ${text.replace(/\s+/g, ' ').slice(0, 400)}`);
      if (!/Request fresh submission/i.test(text)) throw new Error('Request fresh submission option missing');
      await shot(adminPage, 'admin-identity-review-desktop');
      return `case=${created.caseId}`;
    });
    // Request correction, then resubmit, then approve.
    const correction = await api(adminToken, 'POST', `/api/v1/admin/identity/cases/${created.caseId}/decision`, {
      decision: 'request_info', reasonCode: 'correction_required', notes: 'Release validation: please resubmit to confirm workflow.',
    });
    record('admin records correction request', correction.ok, `status=${correction.status}`);
    const correctionDetail = await api(adminToken, 'GET', `/api/v1/admin/identity/cases/${created.caseId}`);
    record('admin detail shows SLA exclusion reasons after correction', correctionDetail.ok && (correctionDetail.json?.sla?.reasons || []).includes('correction_required'), JSON.stringify(correctionDetail.json?.sla || {}).slice(0, 200));
    const resubmit = await api(contributorToken, 'POST', `/api/v1/contributor/verification/identity/case/${created.caseId}/extracted`, {
      extracted: { fullName: 'Release Contributor' }, corrected: { fullName: 'Release Contributor' }, idempotencyKey: `${RUN}-resubmit-1`,
    });
    record('contributor resubmits after correction', resubmit.ok && resubmit.json?.case?.submissionCount === 2 && resubmit.json?.case?.decisionOutcome == null, `status=${resubmit.status}`);
    const approve = await api(adminToken, 'POST', `/api/v1/admin/identity/cases/${created.caseId}/decision`, {
      decision: 'approve', reasonCode: 'approved', notes: 'Release validation: manual decision recorded.',
    });
    record('admin records final manual decision', approve.ok, `status=${approve.status}`);
    const finalDetail = await api(adminToken, 'GET', `/api/v1/admin/identity/cases/${created.caseId}`);
    const decisions = finalDetail.json?.decisions || [];
    const events = finalDetail.json?.submissionEvents || [];
    const finalStatus = finalDetail.json?.case?.status;
    record('identity workflow history persisted', decisions.length === 2 && events.length === 2 && finalStatus === 'verified', `decisionCount=${decisions.length} eventCount=${events.length} status=${finalStatus}`);
    record('final decision excludes case from automated SLA', finalDetail.ok && (finalDetail.json?.sla?.reasons || []).includes('final_decision_recorded'), JSON.stringify(finalDetail.json?.sla?.reasons || []));
  }
  // Read-only inspection of one real legacy case (never mutated).
  const legacy = await api(adminToken, 'GET', '/api/v1/admin/identity/cases/d83ef311-b140-4caf-a305-1efd4f6cc81c');
  record('legacy case detail exposes missing-submission exclusion', legacy.ok && (legacy.json?.sla?.reasons || []).includes('missing_submitted_at'), `status=${legacy.status} reasons=${JSON.stringify(legacy.json?.sla?.reasons || [])}`);

  // Admin security: contributor/company cannot access admin APIs; audit log read works for admin.
  const contributorDenied = await api(contributorToken, 'POST', `/api/v1/admin/identity/cases/${created.caseId || '00000000-0000-4000-8000-000000000000'}/decision`, { decision: 'approve', notes: 'unauthorized' });
  record('contributor denied identity decision endpoint', contributorDenied.status === 403, `status=${contributorDenied.status}`);
  const auditRes = await api(adminToken, 'GET', '/api/v1/admin/audit-logs?page=1&pageSize=5');
  record('admin audit log endpoint accessible', auditRes.ok, `status=${auditRes.status}`);
  await adminCtx.close();

  // Company browser journey.
  const companyCtx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 } });
  const companyPage = await loginBrowser(companyCtx, state.company.email);
  attachErrorCapture(companyPage, 'company');
  const companyRoutes = [
    ['company dashboard', '/company/dashboard', /Dashboard|Overview|company|Company/i],
    ['company onboarding', '/company/onboarding', /Onboarding|onboarding|Organization/i],
    ['company organization', '/company/organization', /Organization|organization/i],
    ['company projects', '/company/projects', /Project|project/i],
    ['company project creation', '/company/projects/new', /Project|project|Create/i],
    ['company team', '/company/team', /Team|team/i],
    ['company invitations', '/company/team/invitations', /Invitation|invitation/i],
    ['company notifications', '/company/notifications', /Notification|notification/i],
    ['company preferences', '/company/preferences', /Preference|preference|Settings|settings/i],
    ['company settings', '/company/settings', /Settings|settings|Organization/i],
  ];
  for (const [label, route, pattern] of companyRoutes) {
    const r = await checkPage(companyPage, label, route, pattern, { screenshot: label === 'company projects' || label === 'company organization', viewport: 'desktop' });
    record(`${label} page loads`, r.ok, `route=${route} status=${r.status} body=${r.snippet}`);
  }
  if (projectId) {
    const projectPage = await checkPage(companyPage, 'company project detail', `/company/projects/${projectId}`, new RegExp(`Release Validation Project ${RUN}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), { screenshot: 'company project detail', viewport: 'desktop' });
    record('persisted company project shown in browser', projectPage.ok, `project=${projectId}`);
  }
  const companyAdminDenied = await api(companyToken2, 'GET', '/api/v1/admin/companies');
  record('company denied admin API', companyAdminDenied.status === 403, `status=${companyAdminDenied.status}`);
  const contributorCompanyDenied = await api(contributorToken, 'GET', '/api/v1/companies/organization');
  record('contributor denied company organization API', contributorCompanyDenied.status === 403 || contributorCompanyDenied.status === 404, `status=${contributorCompanyDenied.status}`);
  const companyOrg = await api(companyToken2, 'GET', '/api/v1/companies/organization');
  record('company organization persisted data readable', companyOrg.ok, `status=${companyOrg.status}`);
  await companyCtx.close();

  // Mobile screenshots of key authenticated/public screens.
  const mobileCtx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const mobilePage = await mobileCtx.newPage();
  attachErrorCapture(mobilePage, 'mobile');
  for (const [label, route] of [['mobile-login', '/login'], ['mobile-register', '/register/contributor'], ['mobile-contact', '/contact'], ['mobile-opportunities', '/opportunities']]) {
    await checkPage(mobilePage, label, route, null, { screenshot: label, viewport: 'mobile' });
  }
  await mobileCtx.close();
  await browser.close();
  browser = null;

  // Delete isolated identity data (including encrypted evidence objects) before test users are removed.
  if (created.caseId) await api(contributorToken, 'POST', '/api/v1/contributor/verification/identity/delete', {}).catch(() => undefined);
}

async function cleanup() {
  try {
    if (browser) await browser.close().catch(() => undefined);
    const emails = Object.values(created.emails || {}).map(sqlLit);
    const ids = (created.users || []).map(sqlLit);
    const userIds = ids.length ? `ARRAY[${ids.join(',')}]::uuid[]` : 'ARRAY[]::uuid[]';
    const userIdsText = ids.length ? `ARRAY[${ids.join(',')}]::text[]` : 'ARRAY[]::text[]';
    const userEmails = emails.length ? `ARRAY[${emails.join(',')}]::text[]` : 'ARRAY[]::text[]';
    const projectId = created.projectId ? sqlLit(created.projectId) : null;
    const orgId = created.organizationId ? sqlLit(created.organizationId) : null;
    const oppId = created.opportunityId ? sqlLit(created.opportunityId) : null;
    const statements = [];
    statements.push('SET LOCAL session_replication_role = replica;');
    statements.push(`DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT tc.table_schema, tc.table_name, kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu ON tc.constraint_name=kcu.constraint_name AND tc.table_schema=kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name=tc.constraint_name AND ccu.table_schema=tc.table_schema
        WHERE tc.constraint_type='FOREIGN KEY' AND tc.table_schema='public' AND ccu.table_name='app_users' AND ccu.column_name='id'
      LOOP
        IF r.table_name NOT IN ('app_users', 'company_projects', 'organizations', 'opportunities') THEN
          EXECUTE format('DELETE FROM %I.%I WHERE %I::text = ANY($1)', r.table_schema, r.table_name, r.column_name) USING ${userIdsText};
        END IF;
      END LOOP;
      FOR r IN SELECT tc.table_schema, tc.table_name, kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu ON tc.constraint_name=kcu.constraint_name AND tc.table_schema=kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name=tc.constraint_name AND ccu.table_schema=tc.table_schema
        WHERE tc.constraint_type='FOREIGN KEY' AND tc.table_schema='public' AND ccu.table_name='company_projects' AND ccu.column_name='id'
      LOOP
        ${created.projectId ? `EXECUTE format('DELETE FROM %I.%I WHERE %I::text = $1', r.table_schema, r.table_name, r.column_name) USING '${created.projectId}';` : ''}
      END LOOP;
      FOR r IN SELECT tc.table_schema, tc.table_name, kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu ON tc.constraint_name=kcu.constraint_name AND tc.table_schema=kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name=tc.constraint_name AND ccu.table_schema=tc.table_schema
        WHERE tc.constraint_type='FOREIGN KEY' AND tc.table_schema='public' AND ccu.table_name='organizations' AND ccu.column_name='id'
      LOOP
        ${created.organizationId ? `EXECUTE format('DELETE FROM %I.%I WHERE %I::text = $1', r.table_schema, r.table_name, r.column_name) USING '${created.organizationId}';` : ''}
      END LOOP;
    END $$;`);
    if (projectId) statements.push(`DELETE FROM company_projects WHERE id = ${projectId};`);
    if (orgId) statements.push(`DELETE FROM organizations WHERE id = ${orgId};`);
    if (oppId) statements.push(`DELETE FROM opportunities WHERE id = ${oppId};`);
    statements.push(`DELETE FROM audit_logs WHERE actor_email = ANY(${userEmails}) OR actor_id = ANY(${userIds});`);
    statements.push(`DELETE FROM app_users WHERE id = ANY(${userIds});`);
    statements.push('SET LOCAL session_replication_role = origin;');
    statements.push(`DELETE FROM auth.users WHERE id = ANY(${userIds}) OR email = ANY(${userEmails});`);
    await pgQuery(`BEGIN; ${statements.join('\n')} COMMIT;`);
    console.log('cleanup SQL completed');
  } catch (error) {
    console.error('cleanup warning:', error instanceof Error ? error.message : String(error));
  }
  results.cleanup = { usersRemoved: created.users || [], organizationId: created.organizationId || null, projectId: created.projectId || null, opportunityId: created.opportunityId || null, invitationId: created.invitationId || null };
}

try {
  await main();
} catch (error) {
  results.fatal = error instanceof Error ? error.stack || error.message : String(error);
  console.error('FATAL', results.fatal);
} finally {
  await cleanup();
  results.finishedAt = new Date().toISOString();
  results.failedResponses = results.failedResponses.filter((line) => !/ 401 .*\/api\/v1\/auth\/me/.test(line));
  results.consoleErrors = Array.from(new Set(results.consoleErrors));
  results.failedResponses = Array.from(new Set(results.failedResponses));
  const passed = results.checks.filter((c) => c.ok).length;
  const failed = results.checks.filter((c) => !c.ok).length;
  results.summary = { passed, failed, checks: results.checks.length };
  fs.writeFileSync(path.join(process.cwd(), 'docs', 'audit', 'release-validation-results.json'), JSON.stringify(results, null, 2));
  console.log(`\nSUMMARY passed=${passed} failed=${failed} fatal=${Boolean(results.fatal)}`);
  console.log(`consoleErrors=${results.consoleErrors.length} failedResponses=${results.failedResponses.length}`);
  if (results.fatal || failed > 0) process.exitCode = 1;
}
