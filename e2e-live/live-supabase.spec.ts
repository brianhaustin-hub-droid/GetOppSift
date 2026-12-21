import { test, expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

/**
 * Opt-in live Supabase browser journeys.
 * Run with:
 *   OPPSIFT_RUN_LIVE_BROWSER_TESTS=1 npx playwright test --config=playwright.live.config.ts
 *
 * Creates dedicated `.invalid` synthetic users/records and removes only those records.
 * Preview E2E remains in `e2e/` and does not run this spec.
 */
const RUN = process.env.OPPSIFT_RUN_LIVE_BROWSER_TESTS === '1';
const HAS_SUPABASE =
  Boolean(process.env.SUPABASE_URL) &&
  Boolean(process.env.SUPABASE_PUBLISHABLE_KEY) &&
  Boolean(process.env.SUPABASE_SECRET_KEY);
const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const RUN_ID = `livebrowser-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PASSWORD = 'LiveBrowser!Synthetic#2026';
const EMAILS = {
  contributor: `${RUN_ID}-contributor@oppsift.invalid`,
  company: `${RUN_ID}-company@oppsift.invalid`,
  admin: `${RUN_ID}-admin@oppsift.invalid`,
};
const PROJECT_TITLE = `Live Browser Project ${RUN_ID}`;
const PROFILE_HEADLINE = `Live browser persistence check ${RUN_ID}`;

const state: {
  userIds: string[];
  contributorId?: string;
  companyId?: string;
  adminId?: string;
  companyToken?: string;
  projectId?: string;
  taskId?: string;
  secondCompanyId?: string;
  secondCompanyToken?: string;
  secondCompanyEmail?: string;
  secondProjectId?: string;
} = { userIds: [] };

function adminClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function publishableClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function api(token: string | null, path: string, options: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

async function signInToken(email: string): Promise<string> {
  const client = publishableClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error, error?.message).toBeNull();
  expect(data.session?.access_token).toBeTruthy();
  return data.session!.access_token;
}

async function cleanup() {
  const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
  const admin = adminClient();
  if (accessToken && state.userIds.length > 0) {
    const literals = state.userIds.map((id) => `'${id}'`).join(',');
    const sql = [
      `delete from public.audit_logs where actor_id in (${literals}) or actor_email like '${RUN_ID}%';`,
      `delete from public.notifications where recipient_user_id in (${literals}) or recipient_organization_id in (select id from public.organizations where name like '%${RUN_ID}%');`,
      `delete from public.qa_reviews where contributor_id in (${literals}) or project_title like '%${RUN_ID}%';`,
      `delete from public.task_submissions where contributor_id in (${literals});`,
      `delete from public.task_assignments where contributor_id in (${literals});`,
      `delete from public.project_invitations where contributor_id in (${literals});`,
      `delete from public.project_assignments where contributor_id in (${literals});`,
      `delete from public.tasks where project_id in (select id from public.company_projects where title like '%${RUN_ID}%');`,
      `delete from public.task_batches where project_id in (select id from public.company_projects where title like '%${RUN_ID}%');`,
      `delete from public.company_projects where organization_id in (select id from public.organizations where name like '%${RUN_ID}%') or title like '%${RUN_ID}%';`,
      `delete from public.company_datasets where organization_id in (select id from public.organizations where name like '%${RUN_ID}%');`,
      `delete from public.company_user_preferences where user_id in (${literals}) or organization_id in (select id from public.organizations where name like '%${RUN_ID}%');`,
      `delete from public.organization_members where user_id in (${literals}) or organization_id in (select id from public.organizations where name like '%${RUN_ID}%');`,
      `delete from public.organizations where name like '%${RUN_ID}%';`,
      `delete from public.contributor_profiles where user_id in (${literals});`,
      `delete from public.user_roles where user_id in (${literals});`,
    ];
    const ref = new URL(process.env.SUPABASE_URL!).hostname.split('.')[0];
    await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: `begin;\nset local session_replication_role = replica;\n${sql.join('\n')}\ncommit;` }),
    }).catch(() => undefined);
  }
  for (const id of state.userIds) {
    await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

async function login(page: Page, email: string, redirect: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('Enter your password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log In' }).click({ noWaitAfter: true });
  await expect(page).not.toHaveURL(/\/login/);
}

async function logout(page: Page, role: 'contributor' | 'company' | 'admin') {
  if (role === 'contributor') {
    await page.locator('button[aria-haspopup="menu"]').click();
    await page.getByRole('menuitem', { name: /Log Out/i }).click({ noWaitAfter: true });
  } else {
    const label = role === 'company' ? 'Logout' : 'Log Out';
    let button = page.getByRole('button', { name: label }).first();
    if (!(await button.isVisible().catch(() => false))) {
      const openLabel = role === 'company' ? 'Open company navigation' : 'Open admin menu';
      await page.getByRole('button', { name: openLabel }).click();
      button = page.getByRole('button', { name: label }).first();
    }
    await button.click({ noWaitAfter: true });
  }
  await expect(page).toHaveURL(/\/login/);
}

test.describe('Live Supabase browser journeys (opt-in)', () => {
  test.skip(!RUN || !HAS_SUPABASE, 'Live Supabase browser tests are opt-in and need server Supabase credentials.');

  test.beforeAll(async () => {
    const admin = adminClient();
    for (const [key, email] of Object.entries(EMAILS)) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: `Live Browser ${key} ${RUN_ID}` },
      });
      expect(error, error?.message).toBeNull();
      expect(data.user).toBeTruthy();
      state.userIds.push(data.user!.id);
      if (key === 'contributor') state.contributorId = data.user!.id;
      if (key === 'company') state.companyId = data.user!.id;
      if (key === 'admin') state.adminId = data.user!.id;
    }
    const roleInsert = await admin.from('user_roles').insert({ user_id: state.adminId!, role: 'admin' });
    expect(roleInsert.error).toBeNull();

    const companyToken = await signInToken(EMAILS.company);
    state.companyToken = companyToken;
    const provision = await api(companyToken, '/api/v1/companies/provision', {
      method: 'POST',
      body: { organizationName: `Live Browser Org ${RUN_ID}`, country: 'United Kingdom' },
    });
    expect(provision.status).toBe(201);

    const project = await api(companyToken, '/api/v1/companies/projects', {
      method: 'POST',
      body: {
        title: PROJECT_TITLE,
        shortDescription: 'Synthetic project created for live browser persistence verification.',
        workflowType: 'Response evaluation',
        domains: ['AI'],
        requiredSkills: ['Data Evaluation'],
        requiredLanguages: ['English'],
        eligibleCountries: ['United Kingdom'],
        experienceLevel: 'intermediate',
        identityVerificationRequired: false,
        linkedInVerificationRequired: false,
        assessmentRequired: false,
        dataTypes: ['Text'],
        datasetId: null,
        targetContributorCount: 1,
        visibility: 'invite_only',
        startDate: '2026-12-20',
        endDate: '2027-01-20',
        expectedWeeklyHours: 5,
        milestones: [],
        compensationModel: 'hourly',
        rateAmount: 30,
        currency: 'USD',
        estimatedTaskCount: 1,
        estimatedHoursTotal: 10,
        qualityMode: 'single_review',
        samplingPercentage: 25,
        rubricCriteria: ['Accuracy'],
        confidentialityAgreed: true,
        ipTermsAgreed: true,
        submitAction: 'submit',
      },
    });
    expect(project.status).toBe(201);
    state.projectId = project.json.project.id;

    const task = await api(companyToken, '/api/v1/companies/tasks', {
      method: 'POST',
      body: {
        projectId: state.projectId,
        title: `Live Browser Task ${RUN_ID}`,
        format: 'ai_response_evaluation',
        instructions: [],
        requiredSkills: ['Data Evaluation'],
        compensationModel: 'task_based',
        compensationRate: 5,
        currency: 'USD',
        qualityCriteria: ['Accuracy'],
        estimatedMinutes: 10,
      },
    });
    expect(task.status).toBe(201);
    state.taskId = task.json.task.id;

    const publish = await api(companyToken, `/api/v1/companies/tasks/${state.taskId}`, {
      method: 'PATCH',
      body: { status: 'published' },
    });
    expect(publish.status).toBe(200);

    const assignment = await api(companyToken, `/api/v1/companies/tasks/${state.taskId}/assign`, {
      method: 'POST',
      body: { contributorId: state.contributorId },
    });
    expect(assignment.status).toBe(201);

    // Second company organization for cross-tenant isolation checks.
    const secondCompanyEmail = `${RUN_ID}-company2@oppsift.invalid`;
    state.secondCompanyEmail = secondCompanyEmail;
    const secondUser = await admin.auth.admin.createUser({
      email: secondCompanyEmail,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: `Live Browser company2 ${RUN_ID}` },
    });
    expect(secondUser.error, secondUser.error?.message).toBeNull();
    state.secondCompanyId = secondUser.data.user!.id;
    state.userIds.push(state.secondCompanyId);

    const secondToken = await signInToken(secondCompanyEmail);
    state.secondCompanyToken = secondToken;
    const secondProvision = await api(secondToken, '/api/v1/companies/provision', {
      method: 'POST',
      body: { organizationName: `Live Browser Org2 ${RUN_ID}`, country: 'United Kingdom' },
    });
    expect(secondProvision.status).toBe(201);
    const secondProject = await api(secondToken, '/api/v1/companies/projects', {
      method: 'POST',
      body: {
        title: `Live Browser Project2 ${RUN_ID}`,
        shortDescription: 'Second synthetic project for isolation checks.',
        workflowType: 'Response evaluation',
        domains: ['AI'],
        requiredSkills: ['Data Evaluation'],
        requiredLanguages: ['English'],
        eligibleCountries: ['United Kingdom'],
        experienceLevel: 'intermediate',
        identityVerificationRequired: false,
        linkedInVerificationRequired: false,
        assessmentRequired: false,
        dataTypes: ['Text'],
        datasetId: null,
        targetContributorCount: 1,
        visibility: 'invite_only',
        startDate: '2026-12-20',
        endDate: '2027-01-20',
        expectedWeeklyHours: 5,
        milestones: [],
        compensationModel: 'hourly',
        rateAmount: 30,
        currency: 'USD',
        estimatedTaskCount: 1,
        estimatedHoursTotal: 10,
        qualityMode: 'single_review',
        samplingPercentage: 25,
        rubricCriteria: ['Accuracy'],
        confidentialityAgreed: true,
        ipTermsAgreed: true,
        submitAction: 'submit',
      },
    });
    expect(secondProject.status).toBe(201);
    state.secondProjectId = secondProject.json.project.id;

    const contributorToken = await signInToken(EMAILS.contributor);
    const profile = await api(contributorToken, '/api/v1/contributor/profile');
    expect(profile.status).toBe(200);
    const saved = await api(contributorToken, '/api/v1/contributor/profile', {
      method: 'PUT',
      body: {
        ...profile.json.profile,
        legalName: 'Live Browser Contributor',
        displayName: `Live Browser Contributor ${RUN_ID}`,
        headline: PROFILE_HEADLINE,
        countryCode: 'GB',
        timezone: 'Europe/London',
        onboardingCompleted: true,
      },
    });
    expect(saved.status).toBe(200);
  });

  test.afterAll(async () => {
    await cleanup();
  });

  test('contributor signs in, sees persisted profile across reload and sign-out/sign-in, and cannot open admin', async ({ page }) => {
    await login(page, EMAILS.contributor, '/contributor/dashboard');
    await expect(page).toHaveURL(/\/contributor\/dashboard/);
    await page.goto('/contributor/profile', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(PROFILE_HEADLINE).first()).toBeVisible({ timeout: 15_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText(PROFILE_HEADLINE).first()).toBeVisible({ timeout: 15_000 });

    await logout(page, 'contributor');
    await login(page, EMAILS.contributor, '/contributor/profile');
    await expect(page.getByText(PROFILE_HEADLINE).first()).toBeVisible({ timeout: 15_000 });

    await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => new URL(page.url()).pathname).not.toBe('/admin/dashboard');
  });

  test('company signs in, sees persisted project across reload and sign-out/sign-in, and cannot open admin', async ({ page }) => {
    await login(page, EMAILS.company, '/company/dashboard');
    await expect(page).toHaveURL(/\/company\/dashboard/);
    await expect(page.getByText('Company Overview').first()).toBeVisible();

    await page.goto('/company/projects', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(PROJECT_TITLE).first()).toBeVisible();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText(PROJECT_TITLE).first()).toBeVisible();

    await logout(page, 'company');
    await login(page, EMAILS.company, '/company/projects');
    await expect(page.getByText(PROJECT_TITLE).first()).toBeVisible();

    await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => new URL(page.url()).pathname).not.toBe('/admin/dashboard');
  });

  test('admin signs in, loads live admin overview, reloads and signs out', async ({ page }) => {
    await login(page, EMAILS.admin, '/admin/dashboard');
    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await expect(page.getByText('Admin Operations Overview').first()).toBeVisible();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await expect(page.getByText('Admin Operations Overview').first()).toBeVisible();

    await logout(page, 'admin');
    await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login/);
  });

  test('contributor accepts assigned task, saves draft, submits and sees submission (live API)', async () => {
    const contributorToken = await signInToken(EMAILS.contributor);
    const accept = await api(contributorToken, `/api/v1/contributor/tasks/${state.taskId}/accept`, { method: 'POST' });
    expect(accept.status, JSON.stringify(accept.json)).toBe(200);

    const draft = await api(contributorToken, `/api/v1/contributor/tasks/${state.taskId}/draft`, {
      method: 'PUT',
      body: { responsePayload: { answer: 'draft-answer' } },
    });
    expect(draft.status, JSON.stringify(draft.json)).toBe(200);

    const submit = await api(contributorToken, `/api/v1/contributor/tasks/${state.taskId}/submit`, {
      method: 'POST',
      body: { responsePayload: { answer: 'final-answer' } },
    });
    expect(submit.status, JSON.stringify(submit.json)).toBe(201);

    const submissions = await api(contributorToken, '/api/v1/contributor/submissions');
    expect(submissions.status).toBe(200);
    expect(JSON.stringify(submissions.json)).toContain(state.taskId!);

    const task = await api(contributorToken, `/api/v1/contributor/tasks/${state.taskId}`);
    expect(task.status).toBe(200);
  });

  test('company sees its task in organization task list (live API)', async () => {
    const token = await signInToken(EMAILS.company);
    const tasks = await api(token, '/api/v1/companies/tasks');
    expect(tasks.status).toBe(200);
    expect(JSON.stringify(tasks.json)).toContain(state.taskId!);
  });

  test('storage: contributor uploads task deliverable; company accesses; portfolio visibility (live API)', async () => {
    const contributorToken = await signInToken(EMAILS.contributor);
    const smallB64 = Buffer.from('synthetic task deliverable content ' + RUN_ID).toString('base64');
    const upload = await api(contributorToken, `/api/v1/contributor/tasks/${state.taskId}/files`, {
      method: 'POST',
      body: { filename: `deliverable-${RUN_ID}.txt`, contentType: 'text/plain', dataBase64: smallB64 },
    });
    expect(upload.status, JSON.stringify(upload.json)).toBe(201);
    const fileId = upload.json.file.id;

    const listContrib = await api(contributorToken, `/api/v1/contributor/tasks/${state.taskId}/files`);
    expect(listContrib.status).toBe(200);
    expect(JSON.stringify(listContrib.json)).toContain(fileId);

    // unsupported type rejection
    const badType = await api(contributorToken, `/api/v1/contributor/tasks/${state.taskId}/files`, {
      method: 'POST',
      body: { filename: 'bad.exe', contentType: 'application/x-msdownload', dataBase64: smallB64 },
    });
    expect(badType.status).toBe(400);

    // oversized rejection
    const bigB64 = Buffer.alloc(11 * 1024 * 1024).toString('base64');
    const tooBig = await api(contributorToken, `/api/v1/contributor/tasks/${state.taskId}/files`, { method: 'POST', body: { filename: 'big.txt', contentType: 'text/plain', dataBase64: bigB64 } });
    expect(tooBig.status).toBe(400);

    // company access
    const companyToken = await signInToken(EMAILS.company);
    const companyList = await api(companyToken, `/api/v1/companies/projects/${state.projectId}/tasks/${state.taskId}/files`);
    expect(companyList.status).toBe(200);
    expect(JSON.stringify(companyList.json)).toContain(fileId);
    const dl = await api(companyToken, `/api/v1/files/${fileId}/download`);
    expect(dl.status).toBe(200);
    expect(dl.json.url).toBeTruthy();

    // cross-org company rejection
    const secondToken = await signInToken(state.secondCompanyEmail!);
    const crossList = await api(secondToken, `/api/v1/companies/projects/${state.projectId}/tasks/${state.taskId}/files`);
    expect([403, 404]).toContain(crossList.status);
    const crossDl = await api(secondToken, `/api/v1/files/${fileId}/download`);
    expect([403, 404]).toContain(crossDl.status);

    // portfolio files
    const pubB64 = Buffer.from('public portfolio sample ' + RUN_ID).toString('base64');
    const privB64 = Buffer.from('private portfolio sample ' + RUN_ID).toString('base64');
    const pubUpload = await api(contributorToken, '/api/v1/contributor/portfolio/files', {
      method: 'POST',
      body: { filename: `pub-${RUN_ID}.txt`, contentType: 'text/plain', dataBase64: pubB64, visibility: 'public' },
    });
    expect(pubUpload.status, JSON.stringify(pubUpload.json)).toBe(201);
    const pubId = pubUpload.json.file.id;
    const privUpload = await api(contributorToken, '/api/v1/contributor/portfolio/files', {
      method: 'POST',
      body: { filename: `priv-${RUN_ID}.txt`, contentType: 'text/plain', dataBase64: privB64, visibility: 'private' },
    });
    expect(privUpload.status, JSON.stringify(privUpload.json)).toBe(201);
    const privId = privUpload.json.file.id;

    const portList = await api(contributorToken, '/api/v1/contributor/portfolio/files');
    expect(portList.status).toBe(200);
    expect(JSON.stringify(portList.json)).toContain(pubId);
    expect(JSON.stringify(portList.json)).toContain(privId);

    // visibility update
    const visUpdate = await api(contributorToken, `/api/v1/contributor/portfolio/files/${privId}`, {
      method: 'PATCH',
      body: { visibility: 'public' },
    });
    expect(visUpdate.status).toBe(200);
    expect(visUpdate.json.file.visibility).toBe('public');

    // public file is downloadable by an authenticated company user
    const compPubDl = await api(companyToken, `/api/v1/files/${pubId}/download`);
    expect(compPubDl.status).toBe(200);
    expect(compPubDl.json.url).toBeTruthy();

    // private (non-public) file download rejected for company
    await api(contributorToken, `/api/v1/contributor/portfolio/files/${privId}`, { method: 'PATCH', body: { visibility: 'private' } });
    const compPrivDl2 = await api(companyToken, `/api/v1/files/${privId}/download`);
    expect([403, 404]).toContain(compPrivDl2.status);

    // authenticated download of own private file works
    const privDl = await api(contributorToken, `/api/v1/files/${privId}/download`);
    expect(privDl.status).toBe(200);

    // company cannot download private portfolio file
    const compPrivDl = await api(companyToken, `/api/v1/files/${privId}/download`);
    expect([403, 404]).toContain(compPrivDl.status);

    // removal
    const del = await api(contributorToken, `/api/v1/contributor/portfolio/files/${privId}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    // pub remains
    const portList2 = await api(contributorToken, '/api/v1/contributor/portfolio/files');
    expect(JSON.stringify(portList2.json)).toContain(pubId);
    expect(JSON.stringify(portList2.json)).not.toContain(privId);
  });

  test('cross-organization isolation: company cannot access another org project or task (live API)', async () => {
    const token = await signInToken(EMAILS.company);
    const ownProjects = await api(token, '/api/v1/companies/projects');
    expect(ownProjects.status).toBe(200);
    expect(JSON.stringify(ownProjects.json)).not.toContain(`Live Browser Project2 ${RUN_ID}`);

    const crossPatch = await api(token, `/api/v1/companies/projects/${state.secondProjectId}`, {
      method: 'PATCH',
      body: { title: 'Tampered' },
    });
    expect([403, 404]).toContain(crossPatch.status);

    const crossTasks = await api(token, `/api/v1/companies/tasks?projectId=${state.secondProjectId}`);
    expect([200, 403, 404]).toContain(crossTasks.status);
    if (crossTasks.status === 200) {
      expect(JSON.stringify(crossTasks.json)).not.toContain(`Live Browser Project2 ${RUN_ID}`);
    }
  });
});
