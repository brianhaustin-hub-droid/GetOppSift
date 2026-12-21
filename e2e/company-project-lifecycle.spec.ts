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

async function openAs(
  page: import('@playwright/test').Page,
  role: 'contributor' | 'company',
  path: string,
) {
  await page.goto(`/login?redirect=${encodeURIComponent(path)}`);
  await enterPreview(page, role);
  await expect.poll(async () => new URL(page.url()).pathname).toBe(path);
}

test.describe.serial('company project lifecycle (demo mode)', () => {
  test('project creation validates required fields and creates a draft project', async ({
    page,
  }) => {
    await openAs(page, 'company', '/company/projects/new');
    await expect(page.getByText(/step 1 of 11/i)).toBeVisible();

    // Saving with an empty overview must not create a project.
    await page.getByRole('button', { name: /review & submit/i }).click();
    await expect(page.getByText(/step 11 of 11/i)).toBeVisible();
    await page.getByRole('button', { name: /save as draft/i }).click();
    await expect(page.getByText(/complete project overview fields/i).first()).toBeVisible();
    await expect(page.getByText(/step 1 of 11/i)).toBeVisible();
    await expect(page).toHaveURL(/\/company\/projects\/new$/);

    const title = `Lifecycle Project ${Date.now()}`;
    const description =
      'Verify contributor evaluations against transparent rubric scoring criteria across API workflows.';
    await page.getByLabel(/project title/i).fill(title);
    await page.getByLabel(/detailed project objective/i).fill(description);

    await page.getByRole('button', { name: /review & submit/i }).click();
    await expect(page.getByText(/step 11 of 11/i)).toBeVisible();
    await page.getByRole('button', { name: /save as draft/i }).click();

    await expect(page).toHaveURL(/\/company\/projects\/proj-[a-z0-9]+$/);
    await expect(page.getByRole('heading', { name: title }).first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText(/lifecycle status/i).first()).toBeVisible();
    await expect(page.getByText(/^draft$/i).first()).toBeVisible();

    // Created project appears in the project list.
    await openAs(page, 'company', '/company/projects');
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 10000 });
  });

  test('project status transitions, editing, permission checks and task association', async ({
    page,
    request,
  }) => {
    // Create a dedicated project for this test via the preview API.
    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    const contributorLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'contributor' },
    });
    const contributorToken = (await contributorLogin.json()).token as string;
    const title = `Status Lifecycle Project ${Date.now()}`;
    const created = await request.post('/api/v1/companies/projects', {
      headers: { Authorization: `Bearer ${companyToken}` },
      data: {
        title,
        shortDescription: 'Dedicated project used to verify status transitions and task association.',
        workflowType: 'Code review',
        domains: ['Software Engineering'],
        requiredSkills: ['TypeScript'],
        requiredLanguages: ['English'],
        eligibleCountries: ['Global (Remote)'],
        experienceLevel: 'senior',
        identityVerificationRequired: true,
        linkedInVerificationRequired: false,
        assessmentRequired: true,
        dataTypes: ['Code'],
        targetContributorCount: 5,
        visibility: 'invite_only',
        startDate: '2027-01-05',
        endDate: '2027-03-01',
        expectedWeeklyHours: 10,
        milestones: [],
        compensationModel: 'hourly',
        rateAmount: null,
        currency: 'USD',
        estimatedTaskCount: 10,
        estimatedHoursTotal: 10,
        qualityMode: 'single_review',
        samplingPercentage: 25,
        rubricCriteria: ['Accuracy'],
        confidentialityAgreed: true,
        ipTermsAgreed: true,
        submitAction: 'draft',
      },
    });
    expect(created.status()).toBe(201);
    const projectId = (await created.json()).project.id as string;

    // Lifecycle transitions from the project detail UI.
    await openAs(page, 'company', `/company/projects/${projectId}`);
    await expect(page.getByRole('heading', { name: title }).first()).toBeVisible();
    await page.getByRole('button', { name: /submit for review/i }).click();
    await expect(page.getByText(/project status updated/i).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/submitted/i).first()).toBeVisible();

    await page.getByRole('button', { name: /withdraw to draft/i }).click();
    await expect(page.getByText(/project status updated/i).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/^draft$/i).first()).toBeVisible();

    // Unsupported transitions and unauthorized updates are rejected by the API.
    expect(
      (
        await request.patch(`/api/v1/companies/projects/${projectId}`, {
          headers: { Authorization: `Bearer ${companyToken}` },
          data: { status: 'active' },
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await request.patch(`/api/v1/companies/projects/${projectId}`, {
          headers: { Authorization: `Bearer ${contributorToken}` },
          data: { title: 'Contributor edit attempt' },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.patch(`/api/v1/companies/projects/${projectId}`, {
          data: { title: 'Anonymous edit attempt' },
        })
      ).status(),
    ).toBe(401);

    // Editing saves changes and updates both detail and list views.
    const updatedTitle = `${title} Updated`;
    await openAs(page, 'company', `/company/projects/${projectId}/edit`);
    const titleInput = page.locator('form input').first();
    await expect(titleInput).not.toHaveValue('', { timeout: 10000 });
    await titleInput.fill(updatedTitle);
    await page.locator('form textarea').first().fill('Updated acceptance criteria for the project lifecycle check.');
    await page.getByRole('button', { name: /save changes/i }).click();
    await expect(page.getByText(/project configuration saved/i).first()).toBeVisible({
      timeout: 10000,
    });

    await openAs(page, 'company', '/company/projects');
    await expect(page.getByText(updatedTitle).first()).toBeVisible({ timeout: 10000 });

    await openAs(page, 'company', `/company/projects/${projectId}`);
    await expect(page.getByRole('heading', { name: updatedTitle }).first()).toBeVisible();
    await expect(page.getByText(/updated acceptance criteria/i).first()).toBeVisible();

    // Project appears in the task workspace selector and tasks associate with it.
    const taskTitle = `Associated Task ${Date.now()}`;
    await openAs(page, 'company', '/company/tasks');
    const projectSelect = page.getByLabel(/select project workspace/i);
    await expect(projectSelect).toBeVisible({ timeout: 10000 });
    await projectSelect.selectOption(projectId);
    await page.getByLabel(/draft task title/i).fill(taskTitle);
    await page.getByRole('button', { name: /add draft task/i }).click();
    await expect(page.getByText(taskTitle).first()).toBeVisible({ timeout: 10000 });

    const tasksRes = await request.get('/api/v1/companies/tasks', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    expect(tasksRes.status()).toBe(200);
    const tasks = (await tasksRes.json()).tasks as Array<{ title: string; projectId: string }>;
    expect(tasks.find((t) => t.title === taskTitle)?.projectId).toBe(projectId);

    // Archived projects reject task creation and show a clear message in the UI.
    const adminLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'admin' },
    });
    const adminToken = (await adminLogin.json()).token as string;
    const archived = await request.patch(`/api/v1/admin/projects/${projectId}/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { status: 'archived' },
    });
    expect(archived.status()).toBe(200);

    expect(
      (
        await request.post('/api/v1/companies/tasks', {
          headers: { Authorization: `Bearer ${companyToken}` },
          data: { projectId, title: 'Blocked archived task' },
        })
      ).status(),
    ).toBe(409);

    await openAs(page, 'company', `/company/workspace/${projectId}`);
    await expect(
      page.getByText(/task creation is not available for archived or completed projects/i),
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /add draft task/i })).toHaveCount(0);
  });
});
