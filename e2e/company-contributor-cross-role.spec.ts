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

test('company assignment, contributor delivery, revision and approval lifecycle (demo mode)', async ({
  browser,
}) => {
  const companyContext = await browser.newContext();
  const contributorContext = await browser.newContext();
  const companyPage = await companyContext.newPage();
  const contributorPage = await contributorContext.newPage();

  try {
    const title = `Cross Role Lifecycle ${Date.now()}`;

    // Company creates, publishes and assigns a task.
    await openAs(companyPage, 'company', '/company/tasks');
    await expect(companyPage.getByText(/task authoring/i)).toBeVisible();
    await companyPage.getByLabel(/draft task title/i).fill(title);
    await companyPage.getByLabel(/instructions/i).fill('Write a detailed evaluation summary.');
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

    // Contributor sees the assigned task, opens instructions and accepts it.
    await openAs(contributorPage, 'contributor', '/contributor/tasks');
    const taskCard = contributorPage.locator('article').filter({ hasText: title }).first();
    await expect(taskCard).toBeVisible({ timeout: 15000 });
    await taskCard.getByRole('link', { name: /instructions & terms/i }).click();
    await expect(contributorPage.getByRole('heading', { name: title }).first()).toBeVisible();
    await expect(contributorPage.getByText('Write a detailed evaluation summary.')).toBeVisible();
    await contributorPage.getByRole('button', { name: /accept task & open workspace/i }).click();
    await expect(contributorPage).toHaveURL(/\/contributor\/workspace\/task-/);

    // Draft save and continue editing.
    const answer = contributorPage.getByPlaceholder('Author or edit the target response...');
    await answer.fill('First draft answer.');
    await contributorPage.getByRole('button', { name: /save draft/i }).click();
    await expect(contributorPage.getByText(/draft saved/i)).toBeVisible();
    const checklistTab = contributorPage.getByRole('button', { name: 'Checklist' });
    if (await checklistTab.isVisible()) {
      await checklistTab.click();
    }
    await expect(contributorPage.getByText(/^draft$/i)).toBeVisible();
    const workspaceTab = contributorPage.getByRole('button', { name: 'Workspace' });
    if (await workspaceTab.isVisible()) {
      await workspaceTab.click();
    }
    await answer.fill('Updated draft answer before submission.');
    await contributorPage.getByRole('button', { name: /save draft/i }).click();
    await expect(contributorPage.getByText(/draft saved/i)).toBeVisible();

    // Submit the deliverable.
    await contributorPage.getByRole('button', { name: /submit task/i }).click();
    await contributorPage.getByRole('button', { name: /confirm submission/i }).click();
    await expect(contributorPage).toHaveURL(/\/contributor\/submissions/);
    const submissionCard = contributorPage.locator('article').filter({ hasText: title }).first();
    await expect(submissionCard).toBeVisible({ timeout: 15000 });
    await expect(submissionCard.getByText(/^awaiting review$/i)).toBeVisible();

    // Company requests a revision with feedback.
    await openAs(companyPage, 'company', '/company/quality');
    const companyReview = companyPage
      .locator('div.rounded-2xl')
      .filter({ hasText: title })
      .filter({ hasText: /pending review/i })
      .first();
    await expect(companyReview).toBeVisible({ timeout: 15000 });
    await expect(companyReview.getByText(/updated draft answer before submission/i)).toBeVisible();
    await companyReview
      .getByPlaceholder('Enter structured QA reviewer rationale...')
      .fill('Please add more detail to the answer.');
    await companyReview.getByRole('button', { name: /request revision/i }).click();
    await expect(companyPage.getByText(/submission marked revision requested/i)).toBeVisible();

    // Contributor sees feedback and resubmits.
    await openAs(contributorPage, 'contributor', '/contributor/submissions');
    const revisedCard = contributorPage.locator('article').filter({ hasText: title }).first();
    await expect(revisedCard).toBeVisible({ timeout: 15000 });
    await expect(revisedCard.getByText(/^revision required$/i)).toBeVisible();
    await expect(revisedCard.getByText('Please add more detail to the answer.')).toBeVisible();
    await revisedCard.getByRole('link', { name: /open in workspace/i }).click();
    await expect(contributorPage.getByText('Please add more detail to the answer.')).toBeVisible();
    const resubmitAnswer = contributorPage.getByPlaceholder('Author or edit the target response...');
    await expect(resubmitAnswer).toHaveValue('Updated draft answer before submission.');
    await resubmitAnswer.fill('Revised final answer with more detail.');
    await contributorPage.getByRole('button', { name: /submit task/i }).click();
    await contributorPage.getByRole('button', { name: /confirm submission/i }).click();
    await expect(contributorPage).toHaveURL(/\/contributor\/submissions/);
    await expect(
      contributorPage.locator('article').filter({ hasText: title }).first().getByText(/^awaiting review$/i),
    ).toBeVisible({ timeout: 15000 });

    // Company opens the new revision and approves it.
    await openAs(companyPage, 'company', '/company/quality');
    const revisedReview = companyPage
      .locator('div.rounded-2xl')
      .filter({ hasText: title })
      .filter({ hasText: /pending review/i })
      .filter({ hasText: /revised final answer with more detail/i })
      .first();
    await expect(revisedReview).toBeVisible({ timeout: 15000 });
    await revisedReview
      .getByPlaceholder('Enter structured QA reviewer rationale...')
      .fill('Approved after revision.');
    await revisedReview.getByRole('button', { name: /approve deliverable/i }).click();
    await expect(companyPage.getByText(/submission marked approved/i)).toBeVisible();

    // Contributor sees the final approved state and feedback.
    await openAs(contributorPage, 'contributor', '/contributor/submissions');
    const approvedCard = contributorPage.locator('article').filter({ hasText: title }).first();
    await expect(approvedCard).toBeVisible({ timeout: 15000 });
    await expect(approvedCard.getByText(/^approved$/i)).toBeVisible();
    await expect(approvedCard.getByText('Approved after revision.')).toBeVisible();
  } finally {
    await companyContext.close();
    await contributorContext.close();
  }
});

test('cross-role submission security and invalid transitions (demo mode)', async ({ request }) => {
  const companyLogin = await request.post('/api/v1/auth/preview/login', {
    data: { role: 'company' },
  });
  const contributorLogin = await request.post('/api/v1/auth/preview/login', {
    data: { role: 'contributor' },
  });
  const companyToken = (await companyLogin.json()).token as string;
  const contributorToken = (await contributorLogin.json()).token as string;

  // Unauthenticated access is rejected.
  expect((await request.get('/api/v1/contributor/tasks')).status()).toBe(401);
  expect((await request.post('/api/v1/contributor/tasks/any/submit', { data: {} })).status()).toBe(401);

  // Create and publish an unassigned task; contributor cannot access it.
  const securityTitle = `Unassigned security task ${Date.now()}`;
  const created = await request.post('/api/v1/companies/tasks', {
    headers: { Authorization: `Bearer ${companyToken}` },
    data: {
      projectId: 'proj-preview-code-eval',
      title: securityTitle,
      instructions: ['Private instruction'],
    },
  });
  expect(created.status()).toBe(201);
  const taskId = (await created.json()).task.id as string;
  expect(
    (
      await request.patch(`/api/v1/companies/tasks/${taskId}`, {
        headers: { Authorization: `Bearer ${companyToken}` },
        data: { status: 'published' },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.get(`/api/v1/contributor/tasks/${taskId}`, {
        headers: { Authorization: `Bearer ${contributorToken}` },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post(`/api/v1/contributor/tasks/${taskId}/submit`, {
        headers: { Authorization: `Bearer ${contributorToken}` },
        data: { responsePayload: { writtenOutput: 'blocked' } },
      })
    ).status(),
  ).toBe(403);

  // Contributor cannot approve reviews or call company-only endpoints.
  expect(
    (
      await request.post('/api/v1/companies/quality/any/decision', {
        headers: { Authorization: `Bearer ${contributorToken}` },
        data: { status: 'approved', reviewerNotes: 'self approval', rubricScores: {} },
      })
    ).status(),
  ).toBe(403);

  // Submitted work is locked against draft overwrite.
  const assign = await request.post(`/api/v1/companies/tasks/${taskId}/assign`, {
    headers: { Authorization: `Bearer ${companyToken}` },
    data: { contributorId: 'dev-preview-contributor' },
  });
  expect(assign.status()).toBe(201);
  const submit = await request.post(`/api/v1/contributor/tasks/${taskId}/submit`, {
    headers: { Authorization: `Bearer ${contributorToken}` },
    data: { responsePayload: { writtenOutput: 'Submitted once.' } },
  });
  expect(submit.status()).toBe(201);
  const overwrite = await request.post(`/api/v1/contributor/tasks/${taskId}/draft`, {
    headers: { Authorization: `Bearer ${contributorToken}` },
    data: { responsePayload: { writtenOutput: 'Try overwrite.' } },
  });
  expect(overwrite.status()).toBe(409);

  // Leave no pending shared submission behind that could pollute later browser tests.
  const workspace = await request.get('/api/v1/companies/workspace', {
    headers: { Authorization: `Bearer ${companyToken}` },
  });
  const review = ((await workspace.json()).qaReviews as Array<{ id: string; taskTitle: string }>).find(
    (item) => item.taskTitle === securityTitle,
  );
  expect(review).toBeTruthy();
  const approved = await request.post(`/api/v1/companies/quality/${review!.id}/decision`, {
    headers: { Authorization: `Bearer ${companyToken}` },
    data: { status: 'approved', reviewerNotes: 'Security fixture closed.', rubricScores: {} },
  });
  expect(approved.status()).toBe(200);
});
