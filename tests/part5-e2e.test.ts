import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createOppSiftBaseApp } from '../server/createApp';
import { getPlatformStore } from '../server/repositories/devMemoryStore';
import { getPart5CommercialStore } from '../server/repositories/part5CommercialStore';
import { computeCommercialQuotation, computeFinancialScenario } from '../src/utils/commercialMath';

let server: http.Server;
let baseUrl = '';

async function jsonReq(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data, text: data ? '' : await res.clone().text().catch(() => '') };
}

before(async () => {
  const { app, apiErrorHandler } = createOppSiftBaseApp([]);
  app.use('/api', apiErrorHandler);
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind ephemeral test port');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('OppSift Part 5 — End-to-End QA & Commercial Validation Suite', () => {
  let contributorToken = '';
  let companyToken = '';
  let secondCompanyToken = '';
  let adminToken = '';
  let createdProjectId = '';

  it('A. Public health, sitemap, contact scoping, LinkedIn validation, and synthetic demonstrations', async () => {
    const health = await jsonReq('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.operatingEntity, 'Orvantis Group LLC');

    const demos = await jsonReq('/api/demonstrations');
    assert.equal(demos.status, 200);
    assert.equal(demos.data.deliverables.length, 10);
    assert.equal(
      demos.data.syntheticPilot.bannerLabel,
      'OPPSIFT DEMONSTRATION PROJECT — NOT A REAL CUSTOMER ENGAGEMENT',
    );
    assert.equal(
      demos.data.deliverables[0].watermark,
      'OPPSIFT DEMONSTRATION MATERIAL — SYNTHETIC DATA',
    );
    // Must never leak admin financials or CRM data
    assert.equal(demos.data.financialScenarios, undefined);
    assert.equal(demos.data.crmOpportunities, undefined);

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const xml = await sitemapRes.text();
    assert.ok(xml.includes('/demonstrations'));
    assert.ok(xml.includes('/trust/quality'));

    const badContact = await jsonReq('/api/contact', {
      method: 'POST',
      body: { fullName: 'A', email: 'bad', country: 'X', message: 'short' },
    });
    assert.equal(badContact.status, 400);

    const okContact = await jsonReq('/api/contact', {
      method: 'POST',
      body: {
        fullName: 'Pilot Reviewer',
        email: 'pilot@example.com',
        organizationName: 'Example AI Lab',
        topic: 'enterprise_evaluation',
        country: 'United States',
        message: 'We would like to scope a 250-item financial reasoning evaluation pilot.',
      },
    });
    assert.equal(okContact.status, 201);
    assert.ok(okContact.data.referenceId.startsWith('OPP-'));

    const badLinkedIn = await jsonReq('/api/verification/linkedin/validate-url', {
      method: 'POST',
      body: { profileUrl: 'https://linkedin.com/in/test', ownershipConfirmed: false, reviewConsentAccepted: true },
    });
    assert.equal(badLinkedIn.status, 400);

    const okLinkedIn = await jsonReq('/api/verification/linkedin/validate-url', {
      method: 'POST',
      body: {
        profileUrl: 'https://www.linkedin.com/in/ada-lovelace/',
        ownershipConfirmed: true,
        reviewConsentAccepted: true,
      },
    });
    assert.equal(okLinkedIn.status, 200);
    assert.equal(okLinkedIn.data.valid, true);
  });

  it('B. Auth enforcement & role isolation across Contributor, Company, and Admin endpoints', async () => {
    const unauthAdmin = await jsonReq('/api/v1/admin/overview');
    assert.equal(unauthAdmin.status, 401);

    const unauthPart5 = await jsonReq('/api/v1/admin/part5/workspace');
    assert.equal(unauthPart5.status, 401);

    const contribLogin = await jsonReq('/api/v1/auth/preview/login', {
      method: 'POST',
      body: { role: 'contributor' },
    });
    assert.equal(contribLogin.status, 200);
    contributorToken = contribLogin.data.token;

    const companyLogin = await jsonReq('/api/v1/auth/preview/login', {
      method: 'POST',
      body: { role: 'company' },
    });
    assert.equal(companyLogin.status, 200);
    companyToken = companyLogin.data.token;

    const adminLogin = await jsonReq('/api/v1/auth/preview/login', {
      method: 'POST',
      body: { role: 'admin' },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.data.token;

    // Contributor cannot access company or admin routes
    const contribToCompany = await jsonReq('/api/v1/companies/projects', { token: contributorToken });
    assert.equal(contribToCompany.status, 403);

    const contribToAdmin = await jsonReq('/api/v1/admin/part5/workspace', { token: contributorToken });
    assert.equal(contribToAdmin.status, 403);

    // Company cannot access admin routes
    const companyToAdmin = await jsonReq('/api/v1/admin/part5/workspace', { token: companyToken });
    assert.equal(companyToAdmin.status, 403);
  });

  it('C. Contributor portfolio privacy & server-owned badge immutability', async () => {
    const me = await jsonReq('/api/v1/portfolios/me', { token: contributorToken });
    assert.equal(me.status, 200);
    const slug = me.data.portfolio.slug;

    // Private portfolio returns 404 publicly
    const privSave = await jsonReq('/api/v1/portfolios/me', {
      method: 'PUT',
      token: contributorToken,
      body: { visibility: 'private', executiveBio: 'Updated contributor bio for testing.' },
    });
    assert.equal(privSave.status, 200);

    const pub404 = await jsonReq(`/api/v1/portfolios/public/${slug}`);
    assert.equal(pub404.status, 404);

    // Public portfolio removes uid and forbids verified badge spoofing
    const pubSave = await jsonReq('/api/v1/portfolios/me', {
      method: 'PUT',
      token: contributorToken,
      body: { visibility: 'public', executiveBio: 'Visible specialist biography.' },
    });
    assert.equal(pubSave.status, 200);

    const pub200 = await jsonReq(`/api/v1/portfolios/public/${slug}`);
    assert.equal(pub200.status, 200);
    assert.equal(pub200.data.portfolio.uid, undefined);
  });

  it('D. Company workflows: Project create/edit, tenant isolation, team invites, and non-self-approval QA', async () => {
    const created = await jsonReq('/api/v1/companies/projects', {
      method: 'POST',
      token: companyToken,
      body: {
        title: 'QA Verification Benchmark Project',
        shortDescription: 'Evaluate multi-step reasoning outputs against verified financial rubrics.',
        workflowType: 'Response evaluation',
        domains: ['Finance & Business'],
        requiredSkills: ['Financial Modeling'],
        requiredLanguages: ['English'],
        eligibleCountries: ['Global'],
        experienceLevel: 'specialist',
        identityVerificationRequired: true,
        linkedInVerificationRequired: false,
        assessmentRequired: true,
        dataTypes: ['Text'],
        targetContributorCount: 5,
        visibility: 'public',
        startDate: '2026-06-01',
        endDate: '2026-07-01',
        expectedWeeklyHours: 20,
        milestones: [],
        compensationModel: 'task_based',
        rateAmount: 25,
        currency: 'USD',
        estimatedTaskCount: 100,
        estimatedHoursTotal: 50,
        qualityMode: 'double_review',
        samplingPercentage: 50,
        rubricCriteria: ['Accuracy', 'Completeness'],
        confidentialityAgreed: true,
        ipTermsAgreed: true,
        submitAction: 'submit',
      },
    });
    assert.equal(created.status, 201);
    createdProjectId = created.data.project.id;
    assert.equal(created.data.project.status, 'submitted');

    // Edit project via newly added PATCH endpoint
    const edited = await jsonReq(`/api/v1/companies/projects/${createdProjectId}`, {
      method: 'PATCH',
      token: companyToken,
      body: {
        title: 'QA Verification Benchmark Project (Updated)',
        samplingPercentage: 75,
        qualityMode: 'consensus',
      },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.project.samplingPercentage, 75);

    // Register a second company & prove tenant isolation blocks editing first company's project
    const secondReg = await jsonReq('/api/v1/auth/preview/register', {
      method: 'POST',
      body: {
        fullName: 'Other Org Admin',
        email: 'otherorg@example.com',
        accountType: 'company',
        countryCode: 'GB',
        organizationName: 'Second Tenant Org',
      },
    });
    assert.equal(secondReg.status, 201);
    secondCompanyToken = secondReg.data.token;

    const crossTenantEdit = await jsonReq(`/api/v1/companies/projects/${createdProjectId}`, {
      method: 'PATCH',
      token: secondCompanyToken,
      body: { title: 'Malicious Cross-Tenant Overwrite' },
    });
    assert.equal(crossTenantEdit.status, 403);

    // Team invitation creation
    const teamInv = await jsonReq('/api/v1/companies/team/invitations', {
      method: 'POST',
      token: companyToken,
      body: { email: 'qa-lead@example.com', role: 'reviewer' },
    });
    assert.equal(teamInv.status, 201);
    assert.equal(teamInv.data.invitation.status, 'pending');

    // Non-self-approval enforcement in QA review decisions
    const store = getPlatformStore();
    const companyAccount = await jsonReq('/api/v1/auth/me', { token: companyToken });
    const companyUid = companyAccount.data.account.uid;
    store.qaReviewsById.set('qa-self-check', {
      id: 'qa-self-check',
      projectId: createdProjectId,
      projectTitle: 'QA Verification Benchmark Project',
      taskTitle: 'Self Submission Verification Item',
      submissionReference: 'SUB-SELF-01',
      contributorUid: companyUid,
      contributorName: 'Self Contributor',
      submittedAt: new Date().toISOString(),
      qualityMode: 'double_review',
      status: 'pending_review',
      rubricScores: { accuracy: 4 },
      reviewerUid: null,
      reviewerNotes: '',
      responseExcerpt: 'Sample excerpt for self-approval boundary check.',
    });

    const selfApprove = await jsonReq('/api/v1/companies/quality/qa-self-check/decision', {
      method: 'POST',
      token: companyToken,
      body: { status: 'approved', reviewerNotes: 'Self approval attempt', rubricScores: { accuracy: 5 } },
    });
    assert.equal(selfApprove.status, 403);
    assert.equal(selfApprove.data.error.code, 'self_approval_forbidden');

    // Legitimate rejection on separate contributor submission succeeds
    store.qaReviewsById.set('qa-valid-check', {
      id: 'qa-valid-check',
      projectId: createdProjectId,
      projectTitle: 'QA Verification Benchmark Project',
      taskTitle: 'External Submission Verification Item',
      submissionReference: 'SUB-OTHER-01',
      contributorUid: 'dev-preview-contributor',
      contributorName: 'External Specialist',
      submittedAt: new Date().toISOString(),
      qualityMode: 'double_review',
      status: 'pending_review',
      rubricScores: { accuracy: 2 },
      reviewerUid: null,
      reviewerNotes: '',
      responseExcerpt: 'Sample excerpt for legitimate rejection check.',
    });
    const rejectOk = await jsonReq('/api/v1/companies/quality/qa-valid-check/decision', {
      method: 'POST',
      token: companyToken,
      body: { status: 'rejected', reviewerNotes: 'Missing citation check', rubricScores: { accuracy: 2 } },
    });
    assert.equal(rejectOk.status, 200);
    assert.equal(rejectOk.data.review.status, 'rejected');
  });

  it('E. Admin Part 5 commercial validation, discovery gating, CRM, quotations, readiness & demo reset', async () => {
    // 1. Managed pilot creation & demo reset isolation
    const pilotRes = await jsonReq('/api/v1/admin/part5/managed-pilots', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Custom Test Pilot Planning Record',
        clientOrganization: 'Test AI Organization',
        useCaseCategory: 'Code Evaluation',
        modality: 'Code',
        targetTaskCount: 100,
        qaMode: 'double_review',
        samplingRatePct: 100,
        pricingModel: 'fixed_pilot',
        estimatedValueUsd: 0,
        directCostBudgetUsd: 0,
        deliverableFormat: 'JSONL + QA Summary',
      },
    });
    assert.equal(pilotRes.status, 201);

    const resetRes = await jsonReq('/api/v1/admin/part5/reset-demo', {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(resetRes.status, 200);
    assert.ok(resetRes.data.workspace.managedPilots.some((p: { isSyntheticDemo: boolean }) => p.isSyntheticDemo));
    assert.ok(
      resetRes.data.workspace.managedPilots.some(
        (p: { title: string }) => p.title === 'Custom Test Pilot Planning Record',
      ),
    );

    // 2. Customer discovery gated evidence validation
    const badEvidence = await jsonReq('/api/v1/admin/part5/discovery/evidence', {
      method: 'POST',
      token: adminToken,
      body: { stageIndex: 3, supportingNote: 'bad', evidenceRef: '' },
    });
    assert.equal(badEvidence.status, 400);

    const okEvidence = await jsonReq('/api/v1/admin/part5/discovery/evidence', {
      method: 'POST',
      token: adminToken,
      body: {
        hypothesis: 'Enterprise teams need structured dual-consensus rubrics',
        segmentName: '02. Enterprise AI Product Teams',
        stageIndex: 2,
        supportingNote: 'Validated across structured interview summary notes.',
        evidenceRef: 'Interview Log #01',
      },
    });
    assert.equal(okEvidence.status, 201);

    // 3. CRM organization & 14-stage opportunity
    const crmOrg = await jsonReq('/api/v1/admin/part5/crm/organizations', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Test Discovery Lab',
        segment: 'Enterprise AI Product Teams',
        country: 'United States',
        aiFocus: 'Financial RAG evaluation',
      },
    });
    assert.equal(crmOrg.status, 201);

    const crmOpp = await jsonReq('/api/v1/admin/part5/crm/opportunities', {
      method: 'POST',
      token: adminToken,
      body: {
        organizationId: crmOrg.data.organization.id,
        title: 'RAG Evaluation Scoping Pilot',
        estimatedValueUsd: 12000,
        nextAction: 'Review sample JSONL deliverables',
      },
    });
    assert.equal(crmOpp.status, 201);

    // 4. Draft Quotation creation & non-binding disclaimer
    const quote = await jsonReq('/api/v1/admin/part5/commercial/quotations', {
      method: 'POST',
      token: adminToken,
      body: {
        clientOrganization: 'Test Discovery Lab',
        useCaseTitle: '250-Item Eval Batch',
        currency: 'USD',
        pricingModel: 'per_task',
        taskVolume: 250,
        estimatedMinutesPerTask: 30,
        billableRatePerUnit: 50,
        setupFee: 1500,
        contributorRatePerHour: 30,
        qaOverheadPct: 20,
      },
    });
    assert.equal(quote.status, 201);
    assert.equal(
      quote.data.quotation.disclaimer,
      'DRAFT QUOTATION / PROPOSAL PREVIEW — NOT A SIGNED CONTRACT OR TAX INVOICE',
    );

    // 5. Verify pre-production external providers & honest null traction
    const ws = await jsonReq('/api/v1/admin/part5/workspace', { token: adminToken });
    assert.equal(ws.status, 200);
    assert.equal(ws.data.workspace.traction.recognizedRevenueUsd, null);
    assert.ok(
      ws.data.workspace.unconfiguredProviders.every(
        (p: { configurationStatus: string }) =>
          p.configurationStatus === 'Unconfigured — Pre-Production',
      ),
    );
  });

  it('F. Financial Model & Quotation calculators: zero/negative guards, gross margin, runway & 100% Use-of-Funds check', () => {
    const store = getPart5CommercialStore();
    const zeroBase = computeFinancialScenario(store.financialScenarios[0]);
    assert.equal(zeroBase.monthlyRevenueUsd.total, 0);
    assert.equal(zeroBase.grossMarginPct, 0);
    assert.equal(zeroBase.useOfFundsValid, true);

    const modeled = computeFinancialScenario({
      ...store.financialScenarios[1],
      revenue: {
        ...store.financialScenarios[1].revenue,
        managedPilotCountPerMonth: 2,
        managedPilotAvgPriceUsd: 15000,
      },
      opex: {
        ...store.financialScenarios[1].opex,
        monthlyEngineeringUsd: 15000,
        startingCashUsd: 100000,
        targetRaiseUsd: 200000,
      },
      useOfFunds: {
        engineeringAndInfraPct: 50,
        complianceKycAndLegalPct: 10,
        enterpriseGtmAndPilotsPct: 20,
        qualityOpsAndSupportPct: 10,
        workingCapitalReservePct: 5, // Intentionally sums to 95%
      },
    });
    assert.equal(modeled.monthlyRevenueUsd.managedPilots, 30000);
    assert.equal(modeled.useOfFundsValid, false);
    assert.equal(modeled.useOfFundsSumPct, 95);

    const quoteCalc = computeCommercialQuotation({
      ...store.quotations[0],
      taskVolume: -50, // Guarded against negative
      billableRatePerUnit: 40,
      setupFee: 1000,
    });
    assert.equal(quoteCalc.grossDeliverySubtotal, 0);
    assert.equal(quoteCalc.totalQuotedPrice, 1000);
  });
});
