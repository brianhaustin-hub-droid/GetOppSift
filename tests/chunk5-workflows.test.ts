import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createOppSiftBaseApp } from '../server/createApp';
import {
  getSupabaseAdminClient,
  getSupabasePublishableServerClient,
  isSupabaseConfigured,
} from '../server/config/supabase';

/**
 * Part 7 Chunk 5 live persistence verification.
 * Opt-in: OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1
 * Creates temporary `.invalid` synthetic identities and removes only records
 * created during this run. Never targets real customer data.
 */
const RUN = process.env.OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS === '1';
const RUN_ID = `chunk5-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PASSWORD = 'Chunk5!Synthetic#2026';
const STARTED_AT = new Date().toISOString();
const EMAILS = {
  contributorA: `${RUN_ID}-contributor-a@oppsift.invalid`,
  contributorB: `${RUN_ID}-contributor-b@oppsift.invalid`,
  companyA: `${RUN_ID}-company-a@oppsift.invalid`,
  companyB: `${RUN_ID}-company-b@oppsift.invalid`,
  adminA: `${RUN_ID}-admin-a@oppsift.invalid`,
  adminB: `${RUN_ID}-admin-b@oppsift.invalid`,
};

const ids: Record<string, string | undefined> = {};
const authIds: string[] = [];
let server: http.Server;
let baseUrl = '';

async function api(token: string | null, path: string, options: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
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

async function tokenFor(email: string): Promise<string> {
  const client = getSupabasePublishableServerClient();
  assert.ok(client);
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  assert.equal(error, null, error?.message);
  return data.session!.access_token;
}

async function cleanup() {
  const admin = getSupabaseAdminClient();
  const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
  if (!admin) return;
  if (accessToken && authIds.length > 0) {
    const literals = authIds.map((id) => `'${id}'`).join(',');
    const sql = [
      `delete from public.audit_logs where actor_id in (${literals}) or actor_email like '${RUN_ID}%';`,
      `delete from public.managed_pilot_reviews where pilot_id in (select id from public.managed_pilots where created_at >= '${STARTED_AT}');`,
      `delete from public.managed_pilot_milestones where pilot_id in (select id from public.managed_pilots where created_at >= '${STARTED_AT}');`,
      `delete from public.managed_pilot_risks where pilot_id in (select id from public.managed_pilots where created_at >= '${STARTED_AT}');`,
      `delete from public.managed_pilot_feedback where pilot_id in (select id from public.managed_pilots where created_at >= '${STARTED_AT}');`,
      `delete from public.managed_pilot_contributors where pilot_id in (select id from public.managed_pilots where created_at >= '${STARTED_AT}');`,
      `delete from public.quotation_versions where quotation_id in (select id from public.commercial_quotations where created_at >= '${STARTED_AT}');`,
      `delete from public.crm_notes where created_at >= '${STARTED_AT}';`,
      `delete from public.crm_contacts where created_at >= '${STARTED_AT}';`,
      `delete from public.crm_follow_ups where created_at >= '${STARTED_AT}';`,
      `delete from public.crm_opportunities where created_at >= '${STARTED_AT}';`,
      `delete from public.crm_organizations where created_at >= '${STARTED_AT}';`,
      `delete from public.customer_interviews where created_at >= '${STARTED_AT}';`,
      `delete from public.validation_evidence where created_at >= '${STARTED_AT}';`,
      `delete from public.commercial_quotations where created_at >= '${STARTED_AT}';`,
      `delete from public.financial_scenarios where created_at >= '${STARTED_AT}';`,
      `delete from public.enterprise_readiness where created_at >= '${STARTED_AT}';`,
      `delete from public.governance_documents where created_at >= '${STARTED_AT}';`,
      `delete from public.pitch_deck_sections where created_at >= '${STARTED_AT}';`,
      `delete from public.evidence_claims where created_at >= '${STARTED_AT}';`,
      `delete from public.investor_pipeline where created_at >= '${STARTED_AT}';`,
      `delete from public.demo_sample_deliverables where created_at >= '${STARTED_AT}';`,
      `delete from public.managed_pilots where created_at >= '${STARTED_AT}';`,
      `delete from public.funding_readiness_reviews where created_at >= '${STARTED_AT}';`,
      `delete from public.readiness_reviews where created_at >= '${STARTED_AT}';`,
      `delete from public.readiness_remediation_tasks where created_at >= '${STARTED_AT}';`,
      `delete from public.notifications where recipient_user_id in (${literals}) or recipient_organization_id in (select id from public.organizations where name like '%${RUN_ID}%');`,
      `delete from public.qa_reviews where contributor_id in (${literals});`,
      `delete from public.task_submissions where contributor_id in (${literals});`,
      `delete from public.time_sessions where contributor_id in (${literals});`,
      `delete from public.earnings where contributor_id in (${literals});`,
      `delete from public.payouts where contributor_id in (${literals});`,
      `delete from public.disputes where opened_by in (${literals});`,
      `delete from public.support_tickets where contributor_id in (${literals});`,
      `delete from public.company_datasets where organization_id in (select id from public.organizations where name like '%${RUN_ID}%') or created_at >= '${STARTED_AT}';`,
      `delete from public.company_user_preferences where user_id in (${literals}) or organization_id in (select id from public.organizations where name like '%${RUN_ID}%');`,
      `delete from public.assessment_results where contributor_id in (${literals});`,
      `delete from public.assessment_attempts where contributor_id in (${literals});`,
      `delete from public.assessment_questions where created_at >= '${STARTED_AT}';`,
      `delete from public.assessments where created_at >= '${STARTED_AT}';`,
      `delete from public.opportunities where created_at >= '${STARTED_AT}';`,
      `delete from public.task_assignments where contributor_id in (${literals});`,
      `delete from public.tasks where created_at >= '${STARTED_AT}';`,
      `delete from public.task_batches where created_at >= '${STARTED_AT}';`,
      `delete from public.project_invitations where contributor_id in (${literals});`,
      `delete from public.project_shortlists where contributor_id in (${literals});`,
      `delete from public.project_assignments where contributor_id in (${literals});`,
      `delete from public.company_projects where created_at >= '${STARTED_AT}';`,
      `delete from public.organization_invitations where organization_id in (select id from public.organizations where name like '%${RUN_ID}%');`,
      `delete from public.organization_members where organization_id in (select id from public.organizations where name like '%${RUN_ID}%') or user_id in (${literals});`,
      `delete from public.organizations where name like '%${RUN_ID}%';`,
      `delete from public.contributor_preferences where user_id in (${literals});`,
      `delete from public.contributor_skills where user_id in (${literals});`,
      `delete from public.contributor_profiles where user_id in (${literals});`,
      `delete from public.user_roles where user_id in (${literals});`,
    ];
    const ref = new URL(process.env.SUPABASE_URL || '').hostname.split('.')[0];
    await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: `begin;\nset local session_replication_role = replica;\n${sql.join('\n')}\ncommit;` }),
    }).catch(() => undefined);
  }
  for (const id of authIds) {
    await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

describe('Part 7 Chunk 5 — remaining persistent workflows (live, opt-in)', { skip: !RUN || !isSupabaseConfigured() }, () => {
  let contributorA = '';
  let contributorB = '';
  let companyA = '';
  let companyB = '';
  let adminA = '';
  let adminB = '';

  before(async () => {
    const admin = getSupabaseAdminClient();
    assert.ok(admin);
    for (const [key, email] of Object.entries(EMAILS)) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: `Synthetic ${key} ${RUN_ID}` },
      });
      assert.equal(error, null, error?.message);
      assert.ok(data.user);
      ids[key] = data.user.id;
      authIds.push(data.user.id);
    }
    await admin.from('user_roles').insert([
      { user_id: ids.adminA!, role: 'admin' },
      { user_id: ids.adminB!, role: 'admin' },
    ]);
    // Phase 2B.1: grant requires a trusted platform owner authority.
    process.env.OPPSIFT_TRUSTED_PLATFORM_OWNERS = `${ids.adminA},${ids.adminB}`;
    const { app } = createOppSiftBaseApp([]);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    baseUrl = `http://127.0.0.1:${address.port}`;
    contributorA = await tokenFor(EMAILS.contributorA);
    contributorB = await tokenFor(EMAILS.contributorB);
    companyA = await tokenFor(EMAILS.companyA);
    companyB = await tokenFor(EMAILS.companyB);
    adminA = await tokenFor(EMAILS.adminA);
    adminB = await tokenFor(EMAILS.adminB);
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    await cleanup();
  });

  it('persists CRM, discovery, quotations with server financials, scenarios and readiness lifecycle', async () => {
    const ws = await api(adminA, '/api/v1/admin/part5/workspace');
    assert.equal(ws.status, 200);
    assert.ok(ws.json.workspace.sampleDeliverables.every((d: any) => String(d.watermark).includes('SYNTHETIC')));
    assert.ok(ws.json.workspace.financialScenarios.every((s: any) => s.isHypothetical === true));

    const org = await api(adminA, '/api/v1/admin/part5/crm/organizations', {
      method: 'POST',
      body: { name: `Synthetic Prospect ${RUN_ID}`, segment: 'Enterprise AI Product Teams', country: 'United Kingdom', aiFocus: 'Evaluation', website: '', notes: '' },
    });
    assert.equal(org.status, 201);
    ids.crmOrg = org.json.organization.id;
    const contact = await api(adminA, '/api/v1/admin/part5/crm/contacts', {
      method: 'POST',
      body: { organizationId: ids.crmOrg, fullName: 'Synthetic Contact', roleTitle: 'Head of AI', email: 'contact@example.invalid', channel: 'manual' },
    });
    assert.equal(contact.status, 201);
    const note = await api(adminA, '/api/v1/admin/part5/crm/notes', {
      method: 'POST',
      body: { organizationId: ids.crmOrg, noteType: 'finding', noteText: 'Synthetic discovery finding.' },
    });
    assert.equal(note.status, 201);
    const opp = await api(adminA, '/api/v1/admin/part5/crm/opportunities', {
      method: 'POST',
      body: { organizationId: ids.crmOrg, title: 'Synthetic Pilot Opportunity', nextAction: 'Follow up', estimatedValueUsd: 0 },
    });
    assert.equal(opp.status, 201);
    ids.crmOpp = opp.json.opportunity.id;
    assert.equal((await api(adminA, `/api/v1/admin/part5/crm/opportunities/${ids.crmOpp}`, { method: 'PATCH', body: { stageIndex: 3, outcome: 'open' } })).status, 200);
    assert.equal((await api(adminA, `/api/v1/admin/part5/crm/opportunities/${ids.crmOpp}`, { method: 'PATCH', body: { stageIndex: 99 } })).status, 400);
    const follow = await api(adminA, '/api/v1/admin/part5/crm/followups', {
      method: 'POST',
      body: { opportunityId: ids.crmOpp, dueDate: '2027-01-10', taskSummary: 'Send synthetic follow-up' },
    });
    assert.equal(follow.status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/part5/crm/followups/${follow.json.followUp.id}`, { method: 'PATCH', body: { completed: true } })).json.followUp.completed, true);
    const notes = await api(adminA, `/api/v1/admin/part5/crm/notes?organizationId=${ids.crmOrg}`);
    assert.equal(notes.json.notes.length, 1);
    assert.equal((await api(adminA, '/api/v1/admin/part5/crm/notes', { method: 'POST', body: { noteText: 'No target' } })).status, 400);

    const interview = await api(adminA, '/api/v1/admin/part5/discovery/interviews', {
      method: 'POST',
      body: {
        segmentId: 'seg-02', organizationType: 'Synthetic Org', respondentRole: 'Lead', region: 'UK',
        researchStatus: 'completed', consentRecorded: true, interviewDate: '2026-12-19',
        problemSeverity: 'high', willingnessToEvaluatePilot: 'exploring',
        answers: { currentWorkflow: 'Manual review', qaBottlenecks: 'Inconsistent scoring' }, keyInsights: 'Synthetic insight',
      },
    });
    assert.equal(interview.status, 201);
    const evidence = await api(adminA, '/api/v1/admin/part5/discovery/evidence', {
      method: 'POST',
      body: { stageIndex: 2, supportingNote: 'Synthetic supporting note for discovery.', evidenceRef: 'SYN-REF-1' },
    });
    assert.equal(evidence.status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/part5/discovery/evidence/${evidence.json.evidence.id}`, { method: 'PATCH', body: { stageIndex: 3, supportingNote: 'short', evidenceRef: 'x' } })).status, 400);
    assert.equal((await api(adminA, `/api/v1/admin/part5/discovery/evidence/${evidence.json.evidence.id}`, { method: 'PATCH', body: { stageIndex: 3, supportingNote: 'Updated synthetic evidence note.', evidenceRef: 'SYN-REF-2' } })).status, 200);

    const quote = await api(adminA, '/api/v1/admin/part5/commercial/quotations', {
      method: 'POST',
      body: {
        clientOrganization: 'Synthetic Client', useCaseTitle: 'Synthetic Evaluation Quotation', currency: 'USD', pricingModel: 'per_task',
        taskVolume: 100, estimatedMinutesPerTask: 30, billableRatePerUnit: 50, setupFee: 1000, contributorRatePerHour: 30,
        qaOverheadPct: 20, kycUnitsCount: 10, kycUnitCost: 2.5, paymentFeePct: 2.9, infraAndToolingFlat: 100,
        targetGrossMarginFloorPct: 35, timelineWeeks: 4, deliverableFormat: 'JSONL + QA Summary',
      },
    });
    assert.equal(quote.status, 201);
    ids.quotation = quote.json.quotation.id;
    // 100*50 + 1000 = 6000 revenue; direct = 50h*30=1500 + 300 QA + 25 KYC + 174 payment + 100 infra = 2099; profit 3901; margin 65.02%.
    assert.equal(quote.json.quotation.marginSummary.totalQuotedPrice, 6000);
    assert.equal(quote.json.quotation.marginSummary.estimatedGrossProfit, 3901);
    assert.equal(quote.json.quotation.marginSummary.estimatedGrossMarginPct, 65.02);
    const updatedQuote = await api(adminA, `/api/v1/admin/part5/commercial/quotations/${ids.quotation}`, {
      method: 'PATCH',
      body: { taskVolume: 200, legalChecklist: { msaReviewed: true, dpaReviewed: true, ipClauseConfirmed: true, paymentTermsConfirmed: true }, status: 'internal_review' },
    });
    assert.equal(updatedQuote.status, 200);
    assert.equal(updatedQuote.json.quotation.version, 2);
    assert.ok(updatedQuote.json.quotation.marginSummary.totalQuotedPrice > 6000);
    const versions = await api(adminA, `/api/v1/admin/part5/commercial/quotations/${ids.quotation}/versions`);
    assert.ok(versions.json.versions.length >= 2);
    const selfApprove = await api(adminA, `/api/v1/admin/part5/commercial/quotations/${ids.quotation}/approve`, { method: 'POST' });
    assert.equal(selfApprove.status, 403);
    assert.equal(selfApprove.json.error.code, 'separation_of_duties');
    const approved = await api(adminB, `/api/v1/admin/part5/commercial/quotations/${ids.quotation}/approve`, { method: 'POST' });
    assert.equal(approved.status, 200);
    assert.equal(approved.json.quotation.status, 'approved');
    const versionsAfterApproval = await api(adminA, `/api/v1/admin/part5/commercial/quotations/${ids.quotation}/versions`);
    assert.equal(versionsAfterApproval.json.versions.length, 3);
    assert.equal((await api(adminB, `/api/v1/admin/part5/commercial/quotations/${ids.quotation}`, { method: 'PATCH', body: { taskVolume: 1 } })).status, 409);

    const badScenario = await api(adminA, '/api/v1/admin/part5/financial-scenarios/base', { method: 'PUT', body: { useOfFunds: { engineeringAndInfraPct: 10 } } });
    assert.equal(badScenario.status, 400);
    assert.equal(badScenario.json.error.code, 'use_of_funds_invalid');
    const savedScenario = await api(adminA, '/api/v1/admin/part5/financial-scenarios/base', {
      method: 'PUT',
      body: { currency: 'EUR', fxToUsdRate: 1.1, revenue: { managedPilotCountPerMonth: 2 }, useOfFunds: { engineeringAndInfraPct: 40, complianceKycAndLegalPct: 15, enterpriseGtmAndPilotsPct: 25, qualityOpsAndSupportPct: 10, workingCapitalReservePct: 10 } },
    });
    assert.equal(savedScenario.status, 200);
    assert.equal(savedScenario.json.scenario.isHypothetical, true);
    assert.equal(savedScenario.json.scenario.revenue.managedPilotCountPerMonth, 2);

    const funding = await api(adminA, '/api/v1/admin/part5/funding-readiness', {
      method: 'POST',
      body: { scenarioId: 'base', title: 'Synthetic Funding Readiness', requirementsSummary: 'Hypothetical preparation only.', checklist: [{ label: 'Data room index', completed: false, evidenceRef: '' }] },
    });
    assert.equal(funding.status, 201);
    ids.fundingReview = funding.json.assessment.id;
    assert.equal((await api(adminA, `/api/v1/admin/part5/funding-readiness/${ids.fundingReview}`, { method: 'PATCH', body: { status: 'in_review' } })).status, 200);
    assert.equal((await api(adminA, `/api/v1/admin/part5/funding-readiness/${ids.fundingReview}`, { method: 'PATCH', body: { status: 'approved' } })).status, 403);
    const fundingApproved = await api(adminB, `/api/v1/admin/part5/funding-readiness/${ids.fundingReview}`, { method: 'PATCH', body: { status: 'approved' } });
    assert.equal(fundingApproved.status, 200);
    assert.equal(fundingApproved.json.assessment.status, 'approved');

    const readiness = ws.json.workspace.enterpriseReadiness[0];
    const remediation = await api(adminA, `/api/v1/admin/part5/enterprise-readiness/${readiness.id}/remediation-tasks`, {
      method: 'POST', body: { title: 'Synthetic remediation task', owner: 'Engineering', description: 'Track internal gap.' },
    });
    assert.equal(remediation.status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/part5/remediation-tasks/${remediation.json.task.id}`, { method: 'PATCH', body: { status: 'completed' } })).status, 200);
    assert.equal((await api(adminA, `/api/v1/admin/part5/remediation-tasks/${remediation.json.task.id}`, { method: 'PATCH', body: { status: 'open' } })).status, 409);
    assert.equal((await api(adminA, `/api/v1/admin/part5/enterprise-readiness/${readiness.id}/reviews`, { method: 'POST', body: { action: 'approved', notes: 'Internal review only; not a certification.' } })).status, 201);

    const claim = await api(adminA, '/api/v1/admin/part5/evidence-claims', { method: 'POST', body: { claimText: 'Synthetic planning claim only.', classification: 'Planning Assumption' } });
    assert.equal(claim.status, 201);
    const investor = await api(adminA, '/api/v1/admin/part5/investors', { method: 'POST', body: { fundName: 'Synthetic Fund' } });
    assert.equal(investor.status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/part5/investors/${investor.json.investor.id}`, { method: 'PATCH', body: { stage: 'first_meeting' } })).json.investor.stage, 'first_meeting');

    const freshAdmin = await tokenFor(EMAILS.adminA);
    const freshWs = await api(freshAdmin, '/api/v1/admin/part5/workspace');
    assert.ok(freshWs.json.workspace.crmOrganizations.some((o: any) => o.id === ids.crmOrg));
    assert.ok(freshWs.json.workspace.quotations.some((q: any) => q.id === ids.quotation && q.status === 'approved'));
  });

  it('persists managed pilot lifecycle with stage guard, separation of duties, risks, feedback and closure', async () => {
    const create = await api(adminA, '/api/v1/admin/part5/managed-pilots', {
      method: 'POST',
      body: {
        title: 'Synthetic Managed Pilot', clientOrganization: 'Synthetic Client', primaryContact: 'Synthetic Contact',
        useCaseCategory: 'AI Evaluation', modality: 'Text / Reasoning', domainExpertise: ['Evaluation'],
        targetTaskCount: 25, qaMode: 'consensus_review', samplingRatePct: 100, pricingModel: 'fixed_pilot',
        estimatedValueUsd: 0, directCostBudgetUsd: 0, deliverableFormat: 'JSONL + QA Summary', stageNotes: '', objectives: 'Test objectives', scopeSummary: 'Synthetic scope only',
      },
    });
    assert.equal(create.status, 201);
    ids.pilot = create.json.pilot.id;
    const skip = await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}`, { method: 'PATCH', body: { stageIndex: 4 } });
    assert.equal(skip.status, 409);
    assert.equal(skip.json.error.code, 'invalid_transition');
    assert.equal((await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/milestones`, { method: 'POST', body: { title: 'Synthetic Milestone', dueDate: '2027-01-01' } })).status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/risks`, { method: 'POST', body: { title: 'Synthetic Risk', severity: 'high', isBlocker: true } })).status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/feedback`, { method: 'POST', body: { rating: 4, feedback: 'Synthetic feedback', submittedByLabel: 'Synthetic Reviewer' } })).status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/contributors`, { method: 'POST', body: { contributorId: ids.contributorA, roleLabel: 'Evaluator' } })).status, 201);
    for (let i = 1; i <= 5; i += 1) {
      const step = await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}`, { method: 'PATCH', body: { stageIndex: i } });
      assert.equal(step.status, 200);
    }
    const selfApprove = await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/reviews`, { method: 'POST', body: { action: 'approved', notes: 'Self approval should fail.' } });
    assert.equal(selfApprove.status, 403);
    assert.equal(selfApprove.json.error.code, 'separation_of_duties');
    assert.equal((await api(adminB, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/reviews`, { method: 'POST', body: { action: 'approved', notes: 'Independent pilot sign-off.' } })).status, 201);
    assert.equal((await api(adminB, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/reviews`, { method: 'POST', body: { action: 'approved', notes: 'Duplicate approval.' } })).status, 409);
    for (let i = 6; i <= 11; i += 1) {
      assert.equal((await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}`, { method: 'PATCH', body: { stageIndex: i } })).status, 200);
    }
    const closeWithoutSummary = await api(adminB, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/reviews`, { method: 'POST', body: { action: 'closed', notes: 'Close.' } });
    assert.equal(closeWithoutSummary.status, 409);
    assert.equal(closeWithoutSummary.json.error.code, 'closeout_required');
    assert.equal((await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}`, { method: 'PATCH', body: { closeoutSummary: 'Synthetic closeout complete.' } })).status, 200);
    assert.equal((await api(adminB, `/api/v1/admin/part5/managed-pilots/${ids.pilot}/reviews`, { method: 'POST', body: { action: 'closed', notes: 'Closeout verified.' } })).status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/part5/managed-pilots/${ids.pilot}`, { method: 'PATCH', body: { stageNotes: 'Should fail after close.' } })).status, 409);

    const fresh = await api(await tokenFor(EMAILS.adminA), `/api/v1/admin/part5/managed-pilots/${ids.pilot}`);
    assert.equal(fresh.status, 200);
    assert.equal(fresh.json.lifecycle.pilot.stageIndex, 11);
    assert.ok(fresh.json.lifecycle.milestones.length === 1);
    assert.ok(fresh.json.lifecycle.risks.length === 1);
    assert.ok(fresh.json.lifecycle.feedback.length === 1);
    assert.ok(fresh.json.lifecycle.contributors.length === 1);
    assert.ok(fresh.json.lifecycle.reviews.some((r: any) => r.action === 'approved'));
  });

  it('persists company task authoring, tenant isolation, support, settings, billing and team workflows', async () => {
    const provisionA = await api(companyA, '/api/v1/companies/provision', { method: 'POST', body: { organizationName: `Synthetic Org A ${RUN_ID}`, country: 'United Kingdom' } });
    assert.equal(provisionA.status, 201);
    ids.orgA = provisionA.json.organization.id;
    const incompleteOnboarding = await api(companyA, '/api/v1/companies/onboarding', {
      method: 'PUT',
      body: {
        name: `Synthetic Org A ${RUN_ID}`, industry: 'Synthetic AI Testing', website: 'https://example.invalid',
        country: 'United Kingdom', timezone: 'Europe/London', billingCurrency: 'GBP', billingContactEmail: 'billing@example.invalid',
        primaryRepresentative: 'Synthetic Owner', onboardingStep: 10, onboardingCompleted: true, confidentialityAccepted: false,
      },
    });
    assert.equal(incompleteOnboarding.status, 400);
    assert.equal(incompleteOnboarding.json.error.code, 'onboarding_incomplete');
    const onboarding = await api(companyA, '/api/v1/companies/onboarding', {
      method: 'PUT',
      body: {
        name: `Synthetic Org A ${RUN_ID}`, industry: 'Synthetic AI Testing', website: 'https://example.invalid',
        country: 'United Kingdom', timezone: 'Europe/London', billingCurrency: 'GBP', billingContactEmail: 'billing@example.invalid',
        primaryRepresentative: 'Synthetic Owner', onboardingStep: 10, onboardingCompleted: true, confidentialityAccepted: true,
        securityNotes: 'Synthetic onboarding completion.',
      },
    });
    assert.equal(onboarding.status, 200);
    assert.equal(onboarding.json.organization.onboardingCompleted, true);
    assert.equal(onboarding.json.organization.onboardingStep, 10);
    const provisionB = await api(companyB, '/api/v1/companies/provision', { method: 'POST', body: { organizationName: `Synthetic Org B ${RUN_ID}`, country: 'United Kingdom' } });
    assert.equal(provisionB.status, 201);
    ids.orgB = provisionB.json.organization.id;

    const project = await api(companyA, '/api/v1/companies/projects', {
      method: 'POST',
      body: {
        title: 'Synthetic Chunk 5 Project', shortDescription: 'Synthetic project used to test persistent task authoring and isolation.',
        workflowType: 'Response evaluation', domains: ['AI'], requiredSkills: ['Data Evaluation'], requiredLanguages: ['English'],
        eligibleCountries: ['United Kingdom'], experienceLevel: 'intermediate', identityVerificationRequired: false,
        linkedInVerificationRequired: false, assessmentRequired: false, dataTypes: ['Text'], datasetId: null,
        targetContributorCount: 1, visibility: 'invite_only', startDate: '2026-12-20', endDate: '2027-01-20',
        expectedWeeklyHours: 5, milestones: [], compensationModel: 'hourly', rateAmount: 30, currency: 'USD',
        estimatedTaskCount: 2, estimatedHoursTotal: 5, qualityMode: 'single_review', samplingPercentage: 25,
        rubricCriteria: ['Accuracy'], confidentialityAgreed: true, ipTermsAgreed: true, submitAction: 'draft',
      },
    });
    assert.equal(project.status, 201);
    ids.project = project.json.project.id;

    const batch = await api(companyA, '/api/v1/companies/tasks/batches', { method: 'POST', body: { projectId: ids.project, title: 'Synthetic Batch', totalItems: 2 } });
    assert.equal(batch.status, 201);
    ids.batch = batch.json.batch.id;
    const crossBatch = await api(companyB, '/api/v1/companies/tasks/batches', { method: 'POST', body: { projectId: ids.project, title: 'Cross Org Batch', totalItems: 2 } });
    assert.equal(crossBatch.status, 403);
    assert.equal(crossBatch.json.error.code, 'forbidden_tenant');
    assert.equal((await api(companyA, `/api/v1/companies/tasks/batches/${ids.batch}`, { method: 'PATCH', body: { status: 'open' } })).status, 200);
    assert.equal((await api(companyA, `/api/v1/companies/tasks/batches/${ids.batch}`, { method: 'PATCH', body: { status: 'draft' } })).status, 409);

    const task = await api(companyA, '/api/v1/companies/tasks', {
      method: 'POST', body: { projectId: ids.project, batchId: ids.batch, title: 'Synthetic Task', qualityCriteria: ['Accuracy'], requiredSkills: ['Evaluation'], estimatedMinutes: 30 },
    });
    assert.equal(task.status, 201);
    ids.task = task.json.task.id;
    assert.equal(task.json.task.status, 'draft');
    assert.equal((await api(companyB, `/api/v1/companies/tasks/${ids.task}`, { method: 'PATCH', body: { title: 'Stolen task title' } })).status, 403);
    assert.equal((await api(companyA, `/api/v1/companies/tasks/${ids.task}/assign`, { method: 'POST', body: { contributorId: ids.contributorA } })).status, 409);
    const published = await api(companyA, `/api/v1/companies/tasks/${ids.task}`, { method: 'PATCH', body: { status: 'published' } });
    assert.equal(published.status, 200);
    assert.equal(published.json.task.status, 'published');
    assert.equal((await api(companyA, `/api/v1/companies/tasks/${ids.task}/assign`, { method: 'POST', body: { contributorId: ids.contributorA } })).status, 201);
    const contributorTasks = await api(contributorA, '/api/v1/contributor/tasks');
    assert.ok(contributorTasks.json.tasks.some((t: any) => t.task.id === ids.task));
    const crossTasks = await api(companyB, '/api/v1/companies/tasks?projectId=' + ids.project);
    assert.equal(crossTasks.status, 200);
    assert.equal(crossTasks.json.tasks.length, 0);
    assert.equal((await api(companyA, `/api/v1/companies/tasks/${ids.task}`, { method: 'PATCH', body: { status: 'archived' } })).status, 200);
    assert.equal((await api(companyA, `/api/v1/companies/tasks/${ids.task}`, { method: 'PATCH', body: { title: 'Edit archived' } })).status, 409);

    const dataset = await api(companyA, '/api/v1/companies/datasets', {
      method: 'POST',
      body: {
        name: 'Synthetic Dataset Metadata', projectId: ids.project, dataTypes: ['Text'],
        schemaSummary: 'Synthetic schema summary for metadata-only dataset verification.',
        itemCount: 1, retentionDays: 30, piiRedactionPolicy: 'Synthetic data contains no personal information.',
      },
    });
    assert.equal(dataset.status, 201);
    ids.dataset = dataset.json.dataset.id;
    const datasetDetail = await api(companyA, `/api/v1/companies/datasets/${ids.dataset}`);
    assert.equal(datasetDetail.status, 200);
    assert.equal(datasetDetail.json.storage.fileUploadsAvailable, false);
    assert.equal((await api(companyB, `/api/v1/companies/datasets/${ids.dataset}`)).status, 404);
    const crossDataset = await api(companyB, '/api/v1/companies/datasets', {
      method: 'POST',
      body: {
        name: 'Cross-org Dataset Attempt', projectId: ids.project, dataTypes: ['Text'],
        schemaSummary: 'Cross-organization dataset association attempt.',
        itemCount: 1, retentionDays: 30, piiRedactionPolicy: 'No personal data.',
      },
    });
    assert.equal(crossDataset.status, 403);
    assert.equal(crossDataset.json.error.code, 'forbidden_tenant');
    const analytics = await api(companyA, '/api/v1/companies/analytics');
    assert.equal(analytics.status, 200);
    assert.ok(analytics.json.summary);
    const companyNotifications = await api(companyA, '/api/v1/companies/notifications');
    assert.equal(companyNotifications.status, 200);
    assert.ok(Array.isArray(companyNotifications.json.notifications));
    assert.equal(companyNotifications.json.delivery.emailConfigured, false);
    const companyPrefs = await api(companyA, '/api/v1/companies/preferences', {
      method: 'PUT',
      body: { timezone: 'Europe/London', dateFormat: 'iso' },
    });
    assert.equal(companyPrefs.status, 200);
    assert.equal(companyPrefs.json.preferences.timezone, 'Europe/London');
    const loadedCompanyPrefs = await api(companyA, '/api/v1/companies/preferences');
    assert.equal(loadedCompanyPrefs.status, 200);
    assert.equal(loadedCompanyPrefs.json.preferences.dateFormat, 'iso');

    const support = await api(companyA, '/api/v1/companies/support', { method: 'POST', body: { subject: 'Synthetic Company Support', category: 'general', description: 'Synthetic company support issue for persistence testing.' } });
    assert.equal(support.status, 201);
    ids.supportTicket = support.json.ticket.id;
    const reply = await api(companyA, `/api/v1/companies/support/${ids.supportTicket}/replies`, { method: 'POST', body: { body: 'Adding synthetic context.' } });
    assert.equal(reply.status, 201);
    assert.equal(reply.json.ticket.responses.length, 1);
    assert.equal((await api(companyB, `/api/v1/companies/support/${ids.supportTicket}/replies`, { method: 'POST', body: { body: 'Cross tenant reply.' } })).status, 404);
    const listB = await api(companyB, '/api/v1/companies/support');
    assert.ok(!listB.json.tickets.some((t: any) => t.id === ids.supportTicket));
    // The company reply already moved the ticket to in_review.
    assert.equal((await api(adminA, `/api/v1/admin/support-tickets/${ids.supportTicket}/status`, { method: 'PATCH', body: { status: 'in_review' } })).status, 409);
    assert.equal((await api(adminA, `/api/v1/admin/support-tickets/${ids.supportTicket}/status`, { method: 'PATCH', body: { status: 'resolved' } })).status, 200);
    assert.equal((await api(adminA, `/api/v1/admin/support-tickets/${ids.supportTicket}/status`, { method: 'PATCH', body: { status: 'in_review' } })).status, 409);

    const settings = await api(companyA, '/api/v1/companies/settings', { method: 'PATCH', body: { industry: 'Synthetic AI Testing', website: 'https://example.invalid', securityNotes: 'Synthetic security note' } });
    assert.equal(settings.status, 200);
    assert.equal(settings.json.organization.industry, 'Synthetic AI Testing');
    assert.equal(settings.json.organization.securityNotes, 'Synthetic security note');

    const billing = await api(companyA, '/api/v1/companies/billing/settings', { method: 'PATCH', body: { billingContactEmail: 'billing@example.invalid', billingCurrency: 'GBP', invoiceNotes: 'Synthetic PO note' } });
    assert.equal(billing.status, 200);
    assert.equal(billing.json.organization.billingCurrency, 'GBP');
    assert.equal(billing.json.billingSettings.invoiceNotes, 'Synthetic PO note');
    const billingB = await api(companyB, '/api/v1/companies/billing/settings', { method: 'PATCH', body: { billingContactEmail: 'billing-b@example.invalid', billingCurrency: 'USD' } });
    assert.equal(billingB.status, 200);
    assert.equal(billingB.json.organization.billingContactEmail, 'billing-b@example.invalid');
    const billingA = await api(companyA, '/api/v1/companies/billing');
    assert.equal(billingA.json.billingSummary.billingContactEmail, 'billing@example.invalid');

    const invite = await api(companyA, '/api/v1/companies/team/invitations', { method: 'POST', body: { email: EMAILS.contributorB, role: 'reviewer' } });
    assert.equal(invite.status, 201);
    ids.invite = invite.json.invitation.id;
    assert.equal((await api(companyB, `/api/v1/companies/team/invitations/${ids.invite}/revoke`, { method: 'POST' })).status, 404);
    const accepted = await api(contributorB, `/api/v1/companies/team/invitations/${ids.invite}/accept`, { method: 'POST' });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.json.organizationId, ids.orgA);
    const meInvitee = await api(contributorB, '/api/v1/auth/me');
    assert.equal(meInvitee.json.account.role, 'company');
    assert.equal(meInvitee.json.account.organizationId, ids.orgA);
    const bundle = await api(companyA, '/api/v1/companies/organization');
    const inviteeMember = bundle.json.members.find((m: any) => m.uid === ids.contributorB);
    assert.ok(inviteeMember);
    assert.equal(inviteeMember.role, 'reviewer');
    assert.equal((await api(companyA, `/api/v1/companies/team/members/${inviteeMember.id}`, { method: 'PATCH', body: { role: 'project_manager' } })).json.member.role, 'project_manager');
    assert.equal((await api(companyA, `/api/v1/companies/team/members/${inviteeMember.id}`, { method: 'PATCH', body: { status: 'suspended' } })).json.member.status, 'suspended');
    const suspendedMembershipAccess = await api(contributorB, '/api/v1/companies/projects');
    assert.equal(suspendedMembershipAccess.status, 403);
    assert.equal((await api(companyA, `/api/v1/companies/team/members/${inviteeMember.id}`, { method: 'PATCH', body: { status: 'active' } })).json.member.status, 'active');
    assert.equal((await api(contributorB, '/api/v1/companies/projects')).status, 200);
    const selfMember = bundle.json.members.find((m: any) => m.uid === ids.companyA);
    const selfChange = await api(companyA, `/api/v1/companies/team/members/${selfMember.id}`, { method: 'PATCH', body: { role: 'viewer' } });
    assert.equal(selfChange.status, 403);
    assert.equal(selfChange.json.error.code, 'separation_of_duties');
    const invite2 = await api(companyA, '/api/v1/companies/team/invitations', { method: 'POST', body: { email: `revoke-${RUN_ID}@oppsift.invalid`, role: 'viewer' } });
    assert.equal((await api(companyA, `/api/v1/companies/team/invitations/${invite2.json.invitation.id}/revoke`, { method: 'POST' })).json.invitation.status, 'revoked');
  });

  it('persists admin roles, assessments, opportunity authoring, payouts/disputes and demo records', async () => {
    assert.equal((await api(companyA, '/api/v1/admin/part5/workspace')).status, 403);
    assert.equal((await api(adminA, '/api/v1/admin/roles')).status, 200);
    assert.equal((await api(adminA, `/api/v1/admin/roles/${ids.adminA}/grant`, { method: 'POST' })).status, 403);
    assert.equal((await api(adminA, `/api/v1/admin/roles/${ids.adminA}`, { method: 'DELETE' })).status, 403);
    assert.equal((await api(adminA, `/api/v1/admin/roles/${ids.contributorB}/grant`, { method: 'POST' })).status, 201);
    assert.equal((await api(adminA, `/api/v1/admin/roles/${ids.contributorB}`, { method: 'DELETE' })).status, 200);

    const question = await api(adminA, '/api/v1/admin/question-bank', {
      method: 'POST', body: { domain: 'Synthetic Evaluation', format: 'written_critique', difficulty: 'intermediate', prompt: 'Synthetic written evaluation prompt for reviewer testing.', rubricNotes: 'Review accuracy carefully.', tags: ['synthetic'] },
    });
    assert.equal(question.status, 201);
    const assessment = await api(adminA, '/api/v1/admin/assessments', {
      method: 'POST', body: { title: 'Synthetic Written Assessment', category: 'Evaluation', version: '1.0', passingScorePercent: 70, timeLimitMinutes: 30, questionIds: [question.json.question.id] },
    });
    assert.equal(assessment.status, 201);
    ids.assessment = assessment.json.assessment.id;
    assert.equal((await api(adminA, `/api/v1/admin/assessments/${ids.assessment}/status`, { method: 'PATCH', body: { status: 'published' } })).status, 200);
    assert.equal((await api(adminA, `/api/v1/admin/assessments/${ids.assessment}/status`, { method: 'PATCH', body: { status: 'published' } })).status, 409);
    const started = await api(contributorA, `/api/v1/contributor/assessments/${ids.assessment}/attempts`, { method: 'POST' });
    assert.equal(started.status, 201);
    const attemptId = started.json.attempt.attemptId;
    const submitted = await api(contributorA, `/api/v1/contributor/assessment-attempts/${attemptId}/submit`, {
      method: 'POST', body: { answers: { [question.json.question.id]: { questionId: question.json.question.id, textResponse: 'Synthetic written response for manual review.' } } },
    });
    assert.equal(submitted.status, 200);
    assert.equal(submitted.json.result.status, 'under_evaluation');
    const selfReview = await api(adminA, `/api/v1/admin/assessment-attempts/${attemptId}/decision`, { method: 'POST', body: { outcome: 'passed', feedback: 'Reviewed.', retakeEligible: false } });
    assert.equal(selfReview.status, 200);
    assert.equal(selfReview.json.result.status, 'passed');
    assert.equal((await api(adminA, `/api/v1/admin/assessment-attempts/${attemptId}/decision`, { method: 'POST', body: { outcome: 'not_passed', feedback: 'Again.', retakeEligible: true } })).status, 409);
    const contributorResults = await api(contributorA, '/api/v1/contributor/assessment-results');
    assert.equal(contributorResults.status, 200);
    const publishedResult = contributorResults.json.results.find((r: any) => r.attemptId === attemptId);
    assert.ok(publishedResult);
    assert.equal(publishedResult.status, 'passed');
    assert.equal(publishedResult.scoreReleased, true);
    const assessmentAudit = await api(adminA, '/api/v1/admin/audit-logs');
    assert.equal(assessmentAudit.status, 200);
    assert.ok(assessmentAudit.json.logs.some((l: any) => l.action === 'admin_assessment_attempt_reviewed'));

    const oppPayload = {
      slug: `synthetic-single-${RUN_ID}`, title: 'Synthetic Single Opportunity', category: 'Data Annotation', description: 'Synthetic single opportunity created through the admin authoring endpoint.',
      compensationMin: 20, compensationMax: 40, currency: 'USD', isRemote: true, eligibleCountries: ['United Kingdom'], requiredSkills: ['Evaluation'],
    };
    const opp = await api(adminA, '/api/v1/admin/opportunities', { method: 'POST', body: oppPayload });
    assert.equal(opp.status, 201);
    ids.opportunity = opp.json.opportunity.id;
    assert.equal(opp.json.opportunity.publicationStatus, 'draft');
    assert.equal((await api(adminA, '/api/v1/admin/opportunities', { method: 'POST', body: oppPayload })).status, 409);
    assert.equal((await api(adminA, `/api/v1/admin/opportunities/${ids.opportunity}`, { method: 'PATCH', body: { ...oppPayload, title: 'Synthetic Single Opportunity Edited' } })).json.opportunity.title, 'Synthetic Single Opportunity Edited');
    assert.equal((await api(adminA, `/api/v1/admin/opportunities/${ids.opportunity}/status`, { method: 'POST', body: { status: 'published' } })).json.opportunity.publicationStatus, 'published');
    assert.equal((await api(adminA, `/api/v1/admin/opportunities/${ids.opportunity}/status`, { method: 'POST', body: { status: 'draft' } })).status, 409);
    assert.equal((await api(adminA, `/api/v1/admin/opportunities/${ids.opportunity}/status`, { method: 'POST', body: { status: 'archived' } })).json.opportunity.publicationStatus, 'archived');
    assert.equal((await api(adminA, `/api/v1/admin/opportunities/${ids.opportunity}`, { method: 'PATCH', body: oppPayload })).status, 409);

    const admin = getSupabaseAdminClient()!;
    const payout = await admin.from('payouts').insert({ contributor_id: ids.contributorA!, reference: `PO-${RUN_ID}`, amount: 0, currency: 'USD', status: 'pending', method_summary: 'Synthetic no-rail record' }).select('*').single();
    assert.equal(payout.error, null);
    ids.payout = payout.data.id;
    const paid = await api(adminA, `/api/v1/admin/payouts/${ids.payout}/status`, { method: 'PATCH', body: { status: 'paid', note: 'Should never be allowed without provider.' } });
    assert.equal(paid.status, 409);
    assert.equal(paid.json.error.code, 'payment_provider_unconfigured');
    assert.equal((await api(adminA, `/api/v1/admin/payouts/${ids.payout}/status`, { method: 'PATCH', body: { status: 'on_hold', note: 'Synthetic review hold.' } })).json.payout.status, 'on_hold');

    const dispute = await admin.from('disputes').insert({ reference: `DSP-${RUN_ID}`, category: 'quality_review', parties_summary: 'Synthetic parties', summary: 'Synthetic dispute', opened_by: ids.contributorA!, status: 'open' }).select('*').single();
    assert.equal(dispute.error, null);
    ids.dispute = dispute.data.id;
    assert.equal((await api(adminA, `/api/v1/admin/disputes/${ids.dispute}`, { method: 'PATCH', body: { status: 'resolved', resolutionNotes: '' } })).status, 400);
    assert.equal((await api(adminA, `/api/v1/admin/disputes/${ids.dispute}`, { method: 'PATCH', body: { status: 'resolved', resolutionNotes: 'Synthetic resolution.' } })).json.dispute.status, 'resolved');
    assert.equal((await api(adminA, `/api/v1/admin/disputes/${ids.dispute}`, { method: 'PATCH', body: { status: 'investigating' } })).status, 409);

    const demoReset = await api(adminA, '/api/v1/admin/part5/reset-demo', { method: 'POST' });
    assert.equal(demoReset.status, 200);
    assert.ok(demoReset.json.workspace.managedPilots.some((p: any) => p.isSyntheticDemo));
    assert.ok(demoReset.json.workspace.sampleDeliverables.length >= 10);
    assert.ok(demoReset.json.workspace.sampleDeliverables.every((d: any) => String(d.watermark).includes('SYNTHETIC')));
    const publicDemo = await api(null, '/api/demonstrations');
    assert.equal(publicDemo.status, 200);
    assert.ok(String(publicDemo.json.banner).includes('SYNTHETIC'));
    assert.ok(publicDemo.json.syntheticPilot.bannerLabel.includes('NOT A REAL CUSTOMER'));
  });
});
