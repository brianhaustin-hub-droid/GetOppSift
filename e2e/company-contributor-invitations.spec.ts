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

const alexCard = (page: import('@playwright/test').Page) =>
  page.locator('article').filter({ hasText: 'Alex Morgan (Preview)' }).first();

test.describe.serial('company and contributor invitations (demo mode)', () => {
  test('invitation endpoints enforce authentication, roles and ownership', async ({ request }) => {
    expect((await request.get('/api/v1/contributor/invitations')).status()).toBe(401);
    expect(
      (
        await request.post('/api/v1/companies/invitations', {
          data: {
            projectId: 'proj-preview-code-eval',
            contributorUid: 'dev-preview-contributor',
            message: 'Unauthenticated invitation attempt.',
          },
        })
      ).status(),
    ).toBe(401);

    const contributorLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'contributor' },
    });
    const contributorToken = (await contributorLogin.json()).token as string;
    expect(
      (
        await request.post('/api/v1/companies/invitations', {
          headers: { Authorization: `Bearer ${contributorToken}` },
          data: {
            projectId: 'proj-preview-code-eval',
            contributorUid: 'dev-preview-contributor',
            message: 'Contributor cannot invite.',
          },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post('/api/v1/contributor/invitations/unknown-id/respond', {
          headers: { Authorization: `Bearer ${contributorToken}` },
          data: { action: 'accept' },
        })
      ).status(),
    ).toBe(404);

    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    expect(
      (
        await request.post('/api/v1/companies/invitations/unknown-id/cancel', {
          headers: { Authorization: `Bearer ${companyToken}` },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.post('/api/v1/companies/invitations/unknown-id/resend', {
          headers: { Authorization: `Bearer ${companyToken}` },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.post('/api/v1/contributor/invitations/unknown-id/respond', {
          headers: { Authorization: `Bearer ${companyToken}` },
          data: { action: 'accept' },
        })
      ).status(),
    ).toBe(403);

    // A contributor cannot respond to another contributor's invitation.
    const ownershipProject = await request.post('/api/v1/companies/projects', {
      headers: { Authorization: `Bearer ${companyToken}` },
      data: {
        title: `Ownership Check Project ${Date.now()}`,
        shortDescription: 'Project created to verify invitation ownership boundaries.',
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
    expect(ownershipProject.status()).toBe(201);
    const ownershipProjectId = (await ownershipProject.json()).project.id as string;
    const created = await request.post('/api/v1/companies/invitations', {
      headers: { Authorization: `Bearer ${companyToken}` },
      data: {
        projectId: ownershipProjectId,
        contributorUid: 'dev-preview-linguist',
        message: `Invitation owned by Nadia only ${Date.now()}.`,
      },
    });
    expect(created.status()).toBe(201);
    const nadiaInvitationId = (await created.json()).invitation.id as string;
    expect(
      (
        await request.post(`/api/v1/contributor/invitations/${nadiaInvitationId}/respond`, {
          headers: { Authorization: `Bearer ${contributorToken}` },
          data: { action: 'accept' },
        })
      ).status(),
    ).toBe(404);
    const contributorList = await request.get('/api/v1/contributor/invitations', {
      headers: { Authorization: `Bearer ${contributorToken}` },
    });
    const contributorInvites = (await contributorList.json()).invitations as Array<{ id: string }>;
    expect(contributorInvites.some((inv) => inv.id === nadiaInvitationId)).toBe(false);

    // Cancel the Nadia invitation so it does not stay pending.
    const cancelled = await request.post(
      `/api/v1/companies/invitations/${nadiaInvitationId}/cancel`,
      { headers: { Authorization: `Bearer ${companyToken}` } },
    );
    expect(cancelled.status()).toBe(200);
  });

  test('company invites a contributor, contributor accepts and declines, company sees status', async ({
    browser,
    request,
  }) => {
    const companyLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'company' },
    });
    const companyToken = (await companyLogin.json()).token as string;
    const contributorLogin = await request.post('/api/v1/auth/preview/login', {
      data: { role: 'contributor' },
    });
    const contributorToken = (await contributorLogin.json()).token as string;
    const orgResponse = await request.get('/api/v1/companies/organization', {
      headers: { Authorization: `Bearer ${companyToken}` },
    });
    expect(orgResponse.status()).toBe(200);
    const invitingOrgName = (await orgResponse.json()).organization.name as string;

    // Create a dedicated project so the invitation is tied to a concrete project workflow.
    const projectTitle = `Invitation Target Project ${Date.now()}`;
    const createdProject = await request.post('/api/v1/companies/projects', {
      headers: { Authorization: `Bearer ${companyToken}` },
      data: {
        title: projectTitle,
        shortDescription: 'Project created to verify the company to contributor invitation workflow.',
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
    expect(createdProject.status()).toBe(201);
    const projectId = (await createdProject.json()).project.id as string;

    const companyContext = await browser.newContext();
    const contributorContext = await browser.newContext();
    const companyPage = await companyContext.newPage();
    const contributorPage = await contributorContext.newPage();

    try {
      const firstMessage = `We would like you to join our first invitation batch ${Date.now()}.`;

      // Company opens talent discovery and sends the first invitation.
      await openAs(companyPage, 'company', '/company/talent');
      await expect(alexCard(companyPage)).toBeVisible({ timeout: 10000 });
      await alexCard(companyPage).getByRole('button', { name: /invite to project/i }).click();
      const dialog = companyPage.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(/external email delivery is not configured/i)).toBeVisible();
      await dialog.getByLabel(/target project/i).selectOption(projectId);
      await dialog.getByLabel(/invitation message/i).fill(firstMessage);
      await dialog.getByRole('button', { name: /send invitation/i }).click();
      await expect(companyPage.getByText(/invitation created/i).first()).toBeVisible({
        timeout: 10000,
      });
      await expect(dialog).toHaveCount(0);

      // Duplicate active invitation is prevented.
      await alexCard(companyPage).getByRole('button', { name: /invite to project/i }).click();
      const duplicateDialog = companyPage.getByRole('dialog');
      await duplicateDialog.getByLabel(/target project/i).selectOption(projectId);
      await duplicateDialog.getByLabel(/invitation message/i).fill(firstMessage);
      await duplicateDialog.getByRole('button', { name: /send invitation/i }).click();
      await expect(duplicateDialog.getByRole('alert')).toContainText(/pending invitation already exists/i);
      await duplicateDialog.getByRole('button', { name: /^cancel$/i }).click();

      // Company listing shows the pending invitation and the email limitation.
      await openAs(companyPage, 'company', '/company/invitations');
      await expect(companyPage.getByText(/external email delivery is not configured/i).first()).toBeVisible();
      const pendingCard = companyPage
        .locator('article')
        .filter({ hasText: firstMessage })
        .first();
      await expect(pendingCard).toBeVisible({ timeout: 10000 });
      await expect(pendingCard.getByText(/pending/i)).toBeVisible();
      await expect(pendingCard.getByText(projectTitle)).toBeVisible();

      // Contributor sees only their own invitation with company and project details.
      const tasksBefore = await request.get('/api/v1/contributor/tasks', {
        headers: { Authorization: `Bearer ${contributorToken}` },
      });
      const taskCountBefore = ((await tasksBefore.json()).tasks as unknown[]).length;

      await openAs(contributorPage, 'contributor', '/contributor/invitations');
      const contributorCard = contributorPage
        .locator('article')
        .filter({ hasText: firstMessage })
        .first();
      await expect(contributorCard).toBeVisible({ timeout: 10000 });
      await expect(contributorCard.getByText(projectTitle)).toBeVisible();
      await expect(contributorCard.getByText(invitingOrgName)).toBeVisible();
      await expect(contributorCard.getByText(/pending/i)).toBeVisible();

      await contributorCard.getByRole('button', { name: /accept invitation/i }).click();
      await expect(contributorPage.getByText(/invitation accepted/i).first()).toBeVisible({
        timeout: 10000,
      });
      await expect(contributorCard.getByText(/^accepted$/i)).toBeVisible();

      // Accepting an invitation does not assign tasks.
      const tasksAfter = await request.get('/api/v1/contributor/tasks', {
        headers: { Authorization: `Bearer ${contributorToken}` },
      });
      expect(((await tasksAfter.json()).tasks as unknown[]).length).toBe(taskCountBefore);

      // Company sees accepted status.
      await openAs(companyPage, 'company', '/company/invitations');
      const acceptedCard = companyPage
        .locator('article')
        .filter({ hasText: firstMessage })
        .first();
      await expect(acceptedCard).toBeVisible({ timeout: 10000 });
      await expect(acceptedCard.getByText(/^accepted$/i)).toBeVisible();

      // Create a second invitation and decline it.
      const secondMessage = `Second invitation to test decline ${Date.now()}.`;
      await openAs(companyPage, 'company', '/company/talent');
      await expect(alexCard(companyPage)).toBeVisible({ timeout: 10000 });
      await alexCard(companyPage).getByRole('button', { name: /invite to project/i }).click();
      const secondDialog = companyPage.getByRole('dialog');
      await secondDialog.getByLabel(/target project/i).selectOption(projectId);
      await secondDialog.getByLabel(/invitation message/i).fill(secondMessage);
      await secondDialog.getByRole('button', { name: /send invitation/i }).click();
      await expect(companyPage.getByText(/invitation created/i).first()).toBeVisible({
        timeout: 10000,
      });

      await openAs(contributorPage, 'contributor', '/contributor/invitations');
      const declineCard = contributorPage.locator('article').filter({ hasText: secondMessage }).first();
      await expect(declineCard).toBeVisible({ timeout: 10000 });
      await declineCard.getByRole('button', { name: /decline invitation/i }).click();
      await expect(contributorPage.getByText(/invitation declined/i).first()).toBeVisible({
        timeout: 10000,
      });
      await expect(declineCard.getByText(/^declined$/i)).toBeVisible();

      await openAs(companyPage, 'company', '/company/invitations');
      const declinedCard = companyPage
        .locator('article')
        .filter({ hasText: secondMessage })
        .first();
      await expect(declinedCard).toBeVisible({ timeout: 10000 });
      await expect(declinedCard.getByText(/^declined$/i)).toBeVisible();

      // Create a third invitation, resend it (in-app only), then cancel it.
      const thirdMessage = `Third invitation to test resend and cancel ${Date.now()}.`;
      await openAs(companyPage, 'company', '/company/talent');
      await expect(alexCard(companyPage)).toBeVisible({ timeout: 10000 });
      await alexCard(companyPage).getByRole('button', { name: /invite to project/i }).click();
      const thirdDialog = companyPage.getByRole('dialog');
      await thirdDialog.getByLabel(/target project/i).selectOption(projectId);
      await thirdDialog.getByLabel(/invitation message/i).fill(thirdMessage);
      await thirdDialog.getByRole('button', { name: /send invitation/i }).click();
      await expect(companyPage.getByText(/invitation created/i).first()).toBeVisible({
        timeout: 10000,
      });

      await openAs(companyPage, 'company', '/company/invitations');
      const thirdCard = companyPage.locator('article').filter({ hasText: thirdMessage }).first();
      await expect(thirdCard).toBeVisible({ timeout: 10000 });
      await thirdCard.getByRole('button', { name: /resend in workspace/i }).click();
      await expect(companyPage.getByText(/invitation refreshed/i).first()).toBeVisible({
        timeout: 10000,
      });
      await expect(thirdCard.getByText(/pending/i)).toBeVisible();

      await thirdCard.getByRole('button', { name: /cancel invitation/i }).click();
      await thirdCard.getByRole('button', { name: /confirm cancel/i }).click();
      await expect(companyPage.getByText(/invitation cancelled/i).first()).toBeVisible({
        timeout: 10000,
      });
      await expect(thirdCard.getByText(/^cancelled$/i)).toBeVisible();

      await openAs(contributorPage, 'contributor', '/contributor/invitations');
      const cancelledCard = contributorPage
        .locator('article')
        .filter({ hasText: thirdMessage })
        .first();
      await expect(cancelledCard).toBeVisible({ timeout: 10000 });
      await expect(cancelledCard.getByText(/cancelled by the company/i)).toBeVisible();
      await expect(cancelledCard.getByRole('button', { name: /accept invitation/i })).toHaveCount(0);
    } finally {
      await companyContext.close();
      await contributorContext.close();
    }
  });
});
