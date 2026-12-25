import assert from 'node:assert/strict';
import http from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { after, before, describe, it } from 'node:test';
import { createOppSiftBaseApp } from '../server/createApp';
import {
  getSupabaseAdminClient,
  getSupabasePublishableServerClient,
  isSupabaseConfigured,
} from '../server/config/supabase';

/**
 * Live persistence verification.
 *
 * These tests create temporary synthetic identities in the configured
 * Supabase project. They are opt-in so normal local/unit runs do not write to
 * a hosted project. Run with:
 *   OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1 bun run test
 *
 * The test uses unique addresses under the reserved `.invalid` domain and
 * removes its synthetic records at the end.
 */
const RUN = process.env.OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS === '1';
const RUN_ID = `chunk4-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PASSWORD = 'Chunk4!Synthetic#2026';
const EMAILS = {
  contributorA: `${RUN_ID}-contributor-a@oppsift.invalid`,
  contributorB: `${RUN_ID}-contributor-b@oppsift.invalid`,
  companyA: `${RUN_ID}-company-a@oppsift.invalid`,
  companyB: `${RUN_ID}-company-b@oppsift.invalid`,
  admin: `${RUN_ID}-admin@oppsift.invalid`,
};

interface Ids {
  contributorA?: string;
  contributorB?: string;
  companyA?: string;
  companyB?: string;
  admin?: string;
  orgA?: string;
  orgB?: string;
  projectId?: string;
  opportunityId?: string;
  assessmentId?: string;
  questionId?: string;
  taskId?: string;
}

const ids: Ids = {};
let server: http.Server;
let baseUrl = '';

async function api(
  token: string | null,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<{ status: number; json: any }> {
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
  assert.ok(client, 'publishable Supabase client must exist');
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  assert.equal(error, null, error?.message);
  assert.ok(data.session?.access_token);
  return data.session.access_token;
}

async function cleanup() {
  const admin = getSupabaseAdminClient();
  const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
  if (!admin) return;
  const userIds = Object.values(ids).filter((v): v is string => Boolean(v && v.length === 36));
  const authUserIds = [ids.contributorA, ids.contributorB, ids.companyA, ids.companyB, ids.admin].filter(
    (v): v is string => Boolean(v),
  );

  if (accessToken && authUserIds.length > 0) {
    const literals = authUserIds.map((id) => `'${id}'`).join(',');
    const sql = [
      `delete from public.audit_logs where actor_id in (${literals}) or actor_email like '${RUN_ID}%';`,
      `delete from public.qa_reviews where contributor_id in (${literals});`,
      `delete from public.task_submissions where contributor_id in (${literals});`,
      `delete from public.task_assignments where contributor_id in (${literals});`,
      `delete from public.time_sessions where contributor_id in (${literals});`,
      `delete from public.earnings where contributor_id in (${literals});`,
      `delete from public.payouts where contributor_id in (${literals});`,
      `delete from public.project_training_progress where contributor_id in (${literals});`,
      `delete from public.opportunity_applications where contributor_id in (${literals});`,
      `delete from public.saved_opportunities where contributor_id in (${literals});`,
      `delete from public.contributor_preferences where user_id in (${literals});`,
      `delete from public.notifications where recipient_user_id in (${literals});`,
      `delete from public.support_tickets where contributor_id in (${literals});`,
      `delete from public.contributor_identity_verifications where user_id in (${literals});`,
      `delete from public.contributor_linkedin_verifications where user_id in (${literals});`,
      `delete from public.assessment_results where contributor_id in (${literals});`,
      `delete from public.assessment_attempts where contributor_id in (${literals});`,
      `delete from public.contributor_skills where user_id in (${literals});`,
      `delete from public.contributor_profiles where user_id in (${literals});`,
      `delete from public.project_invitations where contributor_id in (${literals});`,
      `delete from public.project_shortlists where contributor_id in (${literals});`,
      `delete from public.project_assignments where contributor_id in (${literals});`,
    ];
    if (ids.projectId) {
      sql.push(`delete from public.qa_reviews where project_id = '${ids.projectId}';`);
      sql.push(`delete from public.task_submissions where project_id = '${ids.projectId}';`);
      sql.push(`delete from public.deliverables where project_id = '${ids.projectId}';`);
      sql.push(`delete from public.tasks where project_id = '${ids.projectId}';`);
      sql.push(`delete from public.task_batches where project_id = '${ids.projectId}';`);
      sql.push(`delete from public.task_assignments where task_id in (select id from public.tasks where project_id = '${ids.projectId}');`);
      sql.push(`delete from public.company_projects where id = '${ids.projectId}';`);
    }
    for (const orgId of [ids.orgA, ids.orgB].filter((v): v is string => Boolean(v))) {
      sql.push(`delete from public.notifications where recipient_organization_id = '${orgId}';`);
      sql.push(`delete from public.organization_invitations where organization_id = '${orgId}';`);
      sql.push(`delete from public.organization_members where organization_id = '${orgId}';`);
      sql.push(`delete from public.organizations where id = '${orgId}';`);
    }
    if (ids.assessmentId) {
      sql.push(`delete from public.assessment_questions where assessment_id = '${ids.assessmentId}';`);
      sql.push(`delete from public.assessments where id = '${ids.assessmentId}';`);
    }
    if (ids.questionId) sql.push(`delete from public.assessment_questions where id = '${ids.questionId}';`);
    if (ids.opportunityId) {
      sql.push(`delete from public.opportunity_applications where opportunity_id = '${ids.opportunityId}';`);
      sql.push(`delete from public.saved_opportunities where opportunity_id = '${ids.opportunityId}';`);
      sql.push(`delete from public.opportunities where id = '${ids.opportunityId}';`);
    }
    const ref = new URL(process.env.SUPABASE_URL || '').hostname.split('.')[0];
    await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: `begin;\nset local session_replication_role = replica;\n${sql.join('\n')}\ncommit;` }),
    }).catch(() => undefined);
  } else {
    // REST fallback cleanup (audit rows cannot be deleted by design).
    if (ids.projectId) {
      await admin.from('qa_reviews').delete().eq('project_id', ids.projectId);
      await admin.from('task_submissions').delete().eq('project_id', ids.projectId);
      await admin.from('tasks').delete().eq('project_id', ids.projectId);
      await admin.from('task_batches').delete().eq('project_id', ids.projectId);
      await admin.from('company_projects').delete().eq('id', ids.projectId);
    }
  }

  for (const id of authUserIds) {
    await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

describe('Part 7 Chunk 4 — persistent Supabase workflows (live, opt-in)', { skip: !RUN || !isSupabaseConfigured() }, () => {
  let contributorA = '';
  let contributorB = '';
  let companyA = '';
  let companyB = '';
  let adminToken = '';

  before(async () => {
    const admin = getSupabaseAdminClient();
    assert.ok(admin, 'Supabase admin client is required');
    for (const [key, email] of Object.entries(EMAILS)) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: `Synthetic ${key}` },
      });
      assert.equal(error, null, error?.message);
      assert.ok(data.user);
      if (key === 'contributorA') ids.contributorA = data.user.id;
      if (key === 'contributorB') ids.contributorB = data.user.id;
      if (key === 'companyA') ids.companyA = data.user.id;
      if (key === 'companyB') ids.companyB = data.user.id;
      if (key === 'admin') ids.admin = data.user.id;
    }
    await admin.from('user_roles').insert({ user_id: ids.admin!, role: 'admin' });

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
    adminToken = await tokenFor(EMAILS.admin);
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    await cleanup();
  });

  it('persists contributor profile, skills, verification, preferences and support across requests', async () => {
    const initial = await api(contributorA, '/api/v1/contributor/profile');
    assert.equal(initial.status, 200);
    assert.equal(initial.json.profile.uid, ids.contributorA);

    const updated = await api(contributorA, '/api/v1/contributor/profile', {
      method: 'PUT',
      body: {
        ...initial.json.profile,
        legalName: 'Synthetic Contributor A',
        displayName: 'Synthetic Contributor A',
        headline: 'Persistent profile test',
        countryCode: 'GB',
        timezone: 'Europe/London',
        skills: [
          { id: 's1', name: 'Data Evaluation', category: 'AI', selfDeclaredLevel: 'advanced', verificationStatus: 'self_declared' },
        ],
        languages: [{ id: 'l1', language: 'English', reading: 'native', writing: 'native', speaking: 'native', isNativeOrFluent: true, translationExperience: '' }],
        onboardingCompleted: true,
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.profile.headline, 'Persistent profile test');

    const reloaded = await api(contributorA, '/api/v1/contributor/profile');
    assert.equal(reloaded.json.profile.legalName, 'Synthetic Contributor A');
    assert.equal(reloaded.json.profile.skills.length, 1);

    // Cross-user isolation: contributor B sees a separate profile.
    const other = await api(contributorB, '/api/v1/contributor/profile');
    assert.equal(other.json.profile.uid, ids.contributorB);
    assert.notEqual(other.json.profile.legalName, 'Synthetic Contributor A');

    const linkedin = await api(contributorA, '/api/v1/contributor/verification/linkedin', {
      method: 'POST',
      body: {
        profileUrl: 'https://www.linkedin.com/in/synthetic-oppsift-test/',
        ownershipConfirmed: true,
        reviewConsentAccepted: true,
      },
    });
    assert.equal(linkedin.status, 201);
    assert.equal(linkedin.json.verification.status, 'pending_review');

    const identity = await api(contributorA, '/api/v1/contributor/verification/identity/session', {
      method: 'POST',
      body: { countryCode: 'GB', documentType: 'passport' },
    });
    assert.equal(identity.status, 201);
    assert.equal(identity.json.verification.status, 'manual_review_required');

    const pref = await api(contributorA, '/api/v1/contributor/preferences', {
      method: 'PUT',
      body: { preferredLanguage: 'English', timezone: 'Europe/London', countryCode: 'GB' },
    });
    assert.equal(pref.status, 200);
    assert.equal((await api(contributorA, '/api/v1/contributor/preferences')).json.preferences.timezone, 'Europe/London');

    const ticket = await api(contributorA, '/api/v1/contributor/support', {
      method: 'POST',
      body: {
        subject: 'Synthetic support ticket',
        category: 'general',
        description: 'This is a synthetic support request for persistence verification.',
        attachmentNames: [],
      },
    });
    assert.equal(ticket.status, 201);
    const reply = await api(contributorA, `/api/v1/contributor/support/${ticket.json.ticket.id}/replies`, {
      method: 'POST',
      body: { body: 'Synthetic follow-up reply.' },
    });
    assert.equal(reply.status, 201);
    assert.equal(reply.json.ticket.responses.length, 1);
    const tickets = await api(contributorA, '/api/v1/contributor/support');
    assert.equal(tickets.json.tickets.length, 1);
  });

  it('runs assessment governance and server-side scoring without fabricating passes', async () => {
    const question = await api(adminToken, '/api/v1/admin/question-bank', {
      method: 'POST',
      body: {
        domain: 'General Reasoning',
        format: 'multiple_choice',
        difficulty: 'foundational',
        prompt: 'Which option is correct for this synthetic test question?',
        rubricNotes: 'Select option A.',
        tags: ['synthetic'],
      },
    });
    assert.equal(question.status, 201);
    ids.questionId = question.json.question.id;

    const assessment = await api(adminToken, '/api/v1/admin/assessments', {
      method: 'POST',
      body: {
        title: 'Synthetic Persistence Assessment',
        category: 'General Reasoning',
        version: '1.0',
        passingScorePercent: 70,
        timeLimitMinutes: 30,
        questionIds: [ids.questionId],
      },
    });
    assert.equal(assessment.status, 201);
    ids.assessmentId = assessment.json.assessment.id;

    const admin = getSupabaseAdminClient()!;
    await admin.from('assessments').update({ status: 'published' }).eq('id', ids.assessmentId);
    await admin
      .from('assessment_questions')
      .update({
        assessment_id: ids.assessmentId,
        status: 'published',
        payload: {
          instructions: 'Pick A',
          options: [
            { id: 'a', label: 'A' },
            { id: 'b', label: 'B' },
          ],
          correctOptionIds: ['a'],
        },
      })
      .eq('id', ids.questionId);

    const list = await api(contributorA, '/api/v1/contributor/assessments');
    assert.equal(list.status, 200);
    assert.ok(list.json.assessments.some((a: any) => a.id === ids.assessmentId));
    assert.equal(JSON.stringify(list.json.assessments).includes('correctOptionIds'), false);

    const started = await api(contributorA, `/api/v1/contributor/assessments/${ids.assessmentId}/attempts`, { method: 'POST' });
    assert.equal(started.status, 201);
    const attemptId = started.json.attempt.attemptId;
    const saved = await api(contributorA, `/api/v1/contributor/assessment-attempts/${attemptId}`, {
      method: 'PATCH',
      body: { answers: { [ids.questionId!]: { questionId: ids.questionId, selectedOptionIds: ['a'], updatedAt: new Date().toISOString() } } },
    });
    assert.equal(saved.status, 200);

    const wrong = await api(contributorA, `/api/v1/contributor/assessment-attempts/${attemptId}/submit`, {
      method: 'POST',
      body: { answers: { [ids.questionId!]: { questionId: ids.questionId, selectedOptionIds: ['b'], updatedAt: new Date().toISOString() } } },
    });
    assert.equal(wrong.status, 200);
    assert.equal(wrong.json.result.status, 'not_passed');
    assert.equal(wrong.json.result.scoreReleased, true);
  });

  it('persists opportunities, applications, project invitation/tasks, QA, time, earnings and notifications', async () => {
    const csv = [
      'title,slug,category,compensationModel,rateMin,rateMax,currency,eligibleCountries,skills,experienceLevel,description',
      `Synthetic Role ${RUN_ID},synthetic-role-${RUN_ID},Data Annotation,task_based,20,40,USD,Global (Remote),Data Evaluation,intermediate,Synthetic opportunity used only for persistence verification.`,
    ].join('\n');
    const imported = await api(adminToken, '/api/v1/admin/opportunities/import-csv', {
      method: 'POST',
      body: { csvText: csv, publishImmediately: true, dryRun: false },
    });
    assert.equal(imported.status, 200);
    assert.equal(imported.json.report.errorCount, 0);
    const admin = getSupabaseAdminClient()!;
    const { data: opps } = await admin.from('opportunities').select('*').eq('slug', `synthetic-role-${RUN_ID}`);
    assert.ok(opps && opps.length === 1);
    ids.opportunityId = opps[0].id;

    const saved = await api(contributorA, `/api/v1/contributor/opportunities/${ids.opportunityId}/saved`, { method: 'POST' });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.json.savedIds, [ids.opportunityId]);
    const applied = await api(contributorA, `/api/v1/contributor/opportunities/${ids.opportunityId}/applications`, {
      method: 'POST',
      body: { coverNote: 'Synthetic application.' },
    });
    assert.equal(applied.status, 201);
    const duplicate = await api(contributorA, `/api/v1/contributor/opportunities/${ids.opportunityId}/applications`, {
      method: 'POST',
      body: { coverNote: 'Duplicate attempt.' },
    });
    assert.equal(duplicate.status, 409);

    // Company A provisioning and project creation.
    const provision = await api(companyA, '/api/v1/companies/provision', {
      method: 'POST',
      body: { organizationName: `Synthetic Org A ${RUN_ID}`, country: 'United Kingdom' },
    });
    assert.equal(provision.status, 201);
    ids.orgA = provision.json.organization.id;
    const meA = await api(companyA, '/api/v1/auth/me');
    assert.equal(meA.json.account.role, 'company');
    assert.equal(meA.json.account.organizationId, ids.orgA);

    const project = await api(companyA, '/api/v1/companies/projects', {
      method: 'POST',
      body: {
        title: 'Synthetic Persistent Project',
        shortDescription: 'A synthetic project created to verify persistent company workflows.',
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
    assert.equal(project.status, 201);
    ids.projectId = project.json.project.id;
    const editedProject = await api(companyA, `/api/v1/companies/projects/${ids.projectId}`, {
      method: 'PATCH',
      body: { title: 'Synthetic Persistent Project Edited' },
    });
    assert.equal(editedProject.status, 200);
    assert.equal(editedProject.json.project.title, 'Synthetic Persistent Project Edited');

    // Company B cannot modify Company A's project.
    const provisionB = await api(companyB, '/api/v1/companies/provision', {
      method: 'POST',
      body: { organizationName: `Synthetic Org B ${RUN_ID}`, country: 'United States' },
    });
    assert.equal(provisionB.status, 201);
    ids.orgB = provisionB.json.organization.id;
    const projectsB = await api(companyB, '/api/v1/companies/projects');
    assert.equal(projectsB.status, 200);
    assert.equal(projectsB.json.projects.some((p: any) => p.id === ids.projectId), false);
    const orgBundleB = await api(companyB, '/api/v1/companies/organization');
    assert.equal(orgBundleB.status, 200);
    assert.equal(orgBundleB.json.members.some((m: any) => m.uid === ids.companyA), false);
    const forbidden = await api(companyB, `/api/v1/companies/projects/${ids.projectId}`, {
      method: 'PATCH',
      body: { title: 'Cross-tenant change attempt' },
    });
    assert.equal(forbidden.status, 403);

    // Admin activates project, company invites contributor.
    const activated = await api(adminToken, `/api/v1/admin/projects/${ids.projectId}/status`, {
      method: 'PATCH',
      body: { status: 'active' },
    });
    assert.equal(activated.status, 200);

    const publishedPortfolio = await api(contributorA, '/api/v1/contributor/portfolio', {
      method: 'PUT',
      body: { visibility: 'public', headline: 'Persistent profile test', allowCompanyEnquiries: true },
    });
    assert.equal(publishedPortfolio.status, 200);
    assert.equal(publishedPortfolio.json.portfolio.allowCompanyEnquiries, true);
    // Regression: profile screens call /portfolios/me; Supabase sessions must use persistent storage.
    const myPortfolio = await api(contributorA, '/api/v1/portfolios/me');
    assert.equal(myPortfolio.status, 200);
    assert.equal(myPortfolio.json.portfolio.visibility, 'public');
    const myPortfolioAliasUpdate = await api(contributorA, '/api/v1/portfolios/me', {
      method: 'PUT',
      body: { headline: 'Persistent profile test via alias', visibility: 'public' },
    });
    assert.equal(myPortfolioAliasUpdate.status, 200);
    assert.equal(myPortfolioAliasUpdate.json.portfolio.headline, 'Persistent profile test via alias');

    const talent = await api(companyA, `/api/v1/companies/talent?projectId=${ids.projectId}`);
    assert.equal(talent.status, 200);
    assert.ok(talent.json.candidates.some((c: any) => c.uid === ids.contributorA));
    assert.equal(talent.json.candidates.some((c: any) => c.uid === ids.contributorB), false);

    const invitation = await api(companyA, '/api/v1/companies/invitations', {
      method: 'POST',
      body: { projectId: ids.projectId, contributorUid: ids.contributorA, message: 'Synthetic project invitation for testing.' },
    });
    assert.equal(invitation.status, 201);
    const pendingInvitations = await api(contributorA, '/api/v1/contributor/invitations');
    assert.equal(pendingInvitations.status, 200);
    const pendingInvite = pendingInvitations.json.invitations.find((i: any) => i.id === invitation.json.invitation.id);
    assert.ok(pendingInvite);
    const acceptedInvite = await api(contributorA, `/api/v1/contributor/invitations/${pendingInvite.id}/respond`, {
      method: 'POST',
      body: { action: 'accept' },
    });
    assert.equal(acceptedInvite.status, 200);
    assert.equal(acceptedInvite.json.invitation.status, 'accepted');
    const contributorProjects = await api(contributorA, '/api/v1/contributor/projects');
    assert.ok(contributorProjects.json.projects.some((p: any) => p.id === ids.projectId));
    const acceptedProject = contributorProjects.json.projects.find((p: any) => p.id === ids.projectId);
    assert.equal(acceptedProject.status, 'qualified');

    // Prepare synthetic task assignment for contributor A.
    const { data: batch } = await admin
      .from('task_batches')
      .select('id')
      .eq('project_id', ids.projectId)
      .limit(1)
      .single();
    const { data: task, error: taskError } = await admin
      .from('tasks')
      .insert({
        project_id: ids.projectId,
        batch_id: batch!.id,
        title: 'Synthetic Task',
        format: 'ai_response_evaluation',
        instructions: ['Evaluate the synthetic response.'],
        required_skills: ['Data Evaluation'],
        compensation_model: 'hourly',
        compensation_rate: 30,
        currency: 'USD',
        quality_criteria: ['Accuracy'],
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    assert.equal(taskError, null);
    ids.taskId = task.id;
    await admin.from('task_assignments').upsert(
      { task_id: task.id, contributor_id: ids.contributorA, status: 'available' },
      { onConflict: 'task_id,contributor_id' },
    );
    await admin
      .from('project_assignments')
      .update({ status: 'active' })
      .eq('project_id', ids.projectId)
      .eq('contributor_id', ids.contributorA);

    // Contributor B cannot accept or submit A's task.
    const otherTask = await api(contributorB, `/api/v1/contributor/tasks/${ids.taskId}/accept`, { method: 'POST' });
    assert.equal(otherTask.status, 404);
    const otherSubmit = await api(contributorB, `/api/v1/contributor/tasks/${ids.taskId}/submit`, {
      method: 'POST',
      body: { responsePayload: { text: 'unauthorized' } },
    });
    assert.equal(otherSubmit.status, 403);

    // Regression: a contributor cannot save or submit before accepting the task.
    const beforeAccept = await api(contributorA, `/api/v1/contributor/tasks/${ids.taskId}/draft`, {
      method: 'PUT',
      body: { responsePayload: { text: 'Pre-accept draft' } },
    });
    assert.equal(beforeAccept.status, 409);

    const accepted = await api(contributorA, `/api/v1/contributor/tasks/${ids.taskId}/accept`, { method: 'POST' });
    assert.equal(accepted.status, 200);
    const draft = await api(contributorA, `/api/v1/contributor/tasks/${ids.taskId}/draft`, {
      method: 'PUT',
      body: { responsePayload: { text: 'Synthetic draft' } },
    });
    assert.equal(draft.status, 200);
    assert.equal(draft.json.submission.status, 'draft');
    const submitted = await api(contributorA, `/api/v1/contributor/tasks/${ids.taskId}/submit`, {
      method: 'POST',
      body: { responsePayload: { text: 'Synthetic final response' } },
    });
    assert.equal(submitted.status, 201);
    assert.equal(submitted.json.submission.status, 'submitted');

    const workspace = await api(companyA, '/api/v1/companies/workspace');
    assert.equal(workspace.status, 200);
    const review = workspace.json.qaReviews.find((r: any) => r.projectId === ids.projectId && r.status === 'pending_review');
    assert.ok(review);
    const selfApproved = await api(contributorA, `/api/v1/companies/quality/${review.id}/decision`, {
      method: 'POST',
      body: { status: 'approved', reviewerNotes: 'self', rubricScores: { accuracy: 5 } },
    });
    assert.equal(selfApproved.status, 403);

    const revision = await api(companyA, `/api/v1/companies/quality/${review.id}/decision`, {
      method: 'POST',
      body: { status: 'revision_requested', reviewerNotes: 'Synthetic revision requested', rubricScores: { accuracy: 3 } },
    });
    assert.equal(revision.status, 200);
    assert.equal(revision.json.review.status, 'revision_requested');

    const afterRevision = await api(contributorA, '/api/v1/contributor/submissions');
    assert.equal(afterRevision.status, 200);
    const revisionSubmission = afterRevision.json.submissions.find((s: any) => s.taskId === ids.taskId);
    assert.equal(revisionSubmission.status, 'revision_required');
    assert.equal(revisionSubmission.reviewerFeedback, 'Synthetic revision requested');

    const revisedDraft = await api(contributorA, `/api/v1/contributor/tasks/${ids.taskId}/draft`, {
      method: 'PUT',
      body: { responsePayload: { text: 'Synthetic revised draft' } },
    });
    assert.equal(revisedDraft.status, 200);
    assert.equal(revisedDraft.json.submission.status, 'draft');
    const resubmitted = await api(contributorA, `/api/v1/contributor/tasks/${ids.taskId}/submit`, {
      method: 'POST',
      body: { responsePayload: { text: 'Synthetic revised final response' } },
    });
    assert.equal(resubmitted.status, 201);
    assert.equal(resubmitted.json.submission.status, 'submitted');

    const workspaceAfterRevision = await api(companyA, '/api/v1/companies/workspace');
    const projectReviewsAfterRevision = workspaceAfterRevision.json.qaReviews.filter((r: any) => r.projectId === ids.projectId);
    // Regression: a resubmission reuses the same QA review instead of duplicating queue items.
    assert.equal(projectReviewsAfterRevision.length, 1);
    const nextReview = projectReviewsAfterRevision.find((r: any) => r.status === 'pending_review');
    assert.ok(nextReview);
    assert.equal(nextReview.id, review.id);
    assert.equal(nextReview.responsePayload.text, 'Synthetic revised final response');
    const crossOrgDecision = await api(companyB, `/api/v1/companies/quality/${nextReview.id}/decision`, {
      method: 'POST',
      body: { status: 'approved', reviewerNotes: 'Cross-tenant approval attempt', rubricScores: { accuracy: 5 } },
    });
    assert.equal(crossOrgDecision.status, 403);
    const decision = await api(companyA, `/api/v1/companies/quality/${nextReview.id}/decision`, {
      method: 'POST',
      body: { status: 'approved', reviewerNotes: 'Synthetic approval', rubricScores: { accuracy: 5 } },
    });
    assert.equal(decision.status, 200);
    assert.equal(decision.json.review.status, 'approved');

    // Regression: a decided QA review cannot be overwritten by a second decision.
    const duplicateDecision = await api(companyA, `/api/v1/companies/quality/${nextReview.id}/decision`, {
      method: 'POST',
      body: { status: 'revision_requested', reviewerNotes: 'Attempt to reopen', rubricScores: { accuracy: 1 } },
    });
    assert.equal(duplicateDecision.status, 409);

    // Regression: an approved submission is read-only and cannot be overwritten.
    const resubmitAfterApproval = await api(contributorA, `/api/v1/contributor/tasks/${ids.taskId}/submit`, {
      method: 'POST',
      body: { responsePayload: { text: 'Overwrite approved work' } },
    });
    assert.equal(resubmitAfterApproval.status, 409);

    const approvedSubmissions = await api(contributorA, '/api/v1/contributor/submissions');
    const approvedSubmission = approvedSubmissions.json.submissions.find((s: any) => s.taskId === ids.taskId);
    assert.equal(approvedSubmission.status, 'approved');
    assert.equal(approvedSubmission.reviewerFeedback, 'Synthetic approval');

    // Time tracking and earnings.
    const time = await api(contributorA, '/api/v1/contributor/time-sessions', {
      method: 'POST',
      body: { projectId: ids.projectId, taskId: ids.taskId },
    });
    assert.equal(time.status, 201);
    const sessionId = time.json.session.id;
    assert.equal((await api(contributorA, `/api/v1/contributor/time-sessions/${sessionId}`, { method: 'PATCH', body: { action: 'pause' } })).status, 200);
    assert.equal((await api(contributorA, `/api/v1/contributor/time-sessions/${sessionId}`, { method: 'PATCH', body: { action: 'resume' } })).status, 200);
    const ended = await api(contributorA, `/api/v1/contributor/time-sessions/${sessionId}`, { method: 'PATCH', body: { action: 'submit' } });
    assert.equal(ended.status, 200);
    assert.equal(ended.json.session.state, 'awaiting_approval');

    const ownEarnings = await api(contributorA, '/api/v1/contributor/earnings');
    assert.equal(ownEarnings.status, 200);
    assert.ok(Array.isArray(ownEarnings.json.ledger));
    const otherEarnings = await api(contributorB, '/api/v1/contributor/earnings');
    assert.equal(otherEarnings.json.ledger.length, 0);
    const otherSubmissions = await api(contributorB, '/api/v1/contributor/submissions');
    assert.equal(otherSubmissions.status, 200);
    assert.equal(otherSubmissions.json.submissions.length, 0);

    // Notifications and read state.
    const notifications = await api(contributorA, '/api/v1/contributor/notifications');
    assert.equal(notifications.status, 200);
    assert.ok(notifications.json.notifications.length >= 2);
    const first = notifications.json.notifications[0];
    const marked = await api(contributorA, `/api/v1/contributor/notifications/${first.id}/read`, { method: 'POST' });
    assert.equal(marked.status, 200);
    assert.ok(marked.json.notifications.some((n: any) => n.id === first.id && n.read));
  });

  it('enforces administrator authorization and persists admin governance actions', async () => {
    const denied = await api(contributorA, '/api/v1/admin/overview');
    assert.equal(denied.status, 403);
    const deniedCompany = await api(companyA, '/api/v1/admin/overview');
    assert.equal(deniedCompany.status, 403);
    const noToken = await api(null, '/api/v1/auth/me');
    assert.equal(noToken.status, 401);
    const invalidToken = await api('invalid-token', '/api/v1/auth/me');
    assert.equal(invalidToken.status, 401);
    assert.equal(invalidToken.json.error.code, 'invalid_token');
    const noTokenProfile = await api(null, '/api/v1/contributor/profile');
    assert.equal(noTokenProfile.status, 404);
    const invalidTokenProfile = await api('invalid-token', '/api/v1/contributor/profile');
    assert.equal(invalidTokenProfile.status, 401);
    assert.equal(invalidTokenProfile.json.error.code, 'invalid_token');

    // Independent Supabase session sign-in -> sign-out revokes refresh token and clears local session.
    const authClient = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signedIn = await authClient.auth.signInWithPassword({ email: EMAILS.contributorB, password: PASSWORD });
    assert.equal(signedIn.error, null, signedIn.error?.message);
    const refreshToken = signedIn.data.session?.refresh_token;
    assert.ok(refreshToken);
    await authClient.auth.signOut();
    const afterSignOut = await authClient.auth.getSession();
    assert.equal(afterSignOut.data.session, null);
    const refreshAttempt = await fetch(`${process.env.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    assert.notEqual(refreshAttempt.status, 200);
    // Supabase sign-out revokes the user's sessions; obtain a fresh token for the suspension check.
    contributorB = await tokenFor(EMAILS.contributorB);

    const overview = await api(adminToken, '/api/v1/admin/overview');
    assert.equal(overview.status, 200);
    assert.ok(overview.json.metrics.totalContributors >= 2);
    assert.ok(overview.json.metrics.totalCompanies >= 2);

    // Account and organization management with audit trail.
    const accounts = await api(adminToken, `/api/v1/admin/accounts?q=${encodeURIComponent(EMAILS.contributorB)}`);
    assert.equal(accounts.status, 200);
    assert.ok(accounts.json.users.some((u: any) => u.uid === ids.contributorB));
    const suspended = await api(adminToken, `/api/v1/admin/accounts/${ids.contributorB}/suspend`, {
      method: 'POST',
      body: { reason: 'Synthetic administrator journey suspension.' },
    });
    assert.equal(suspended.status, 200);
    assert.equal(suspended.json.user.accountStatus, 'suspended');
    const suspendedAccess = await api(contributorB, '/api/v1/contributor/profile');
    assert.equal(suspendedAccess.status, 403);
    assert.equal(suspendedAccess.json.error.code, 'account_suspended');
    const accountEvents = await api(adminToken, `/api/v1/admin/accounts/${ids.contributorB}/status-events`);
    assert.equal(accountEvents.status, 200);
    assert.ok(accountEvents.json.events.length >= 1);
    const reactivated = await api(adminToken, `/api/v1/admin/accounts/${ids.contributorB}/reactivate`, {
      method: 'POST',
      body: { reason: 'Synthetic administrator journey reactivation.' },
    });
    assert.equal(reactivated.status, 200);
    assert.equal(reactivated.json.user.accountStatus, 'active');

    const adminOrg = await api(adminToken, `/api/v1/admin/companies/${ids.orgB}`);
    assert.equal(adminOrg.status, 200);
    assert.ok(adminOrg.json.organization.id === ids.orgB);
    const orgMembers = await api(adminToken, `/api/v1/admin/companies/${ids.orgB}/members`);
    assert.equal(orgMembers.status, 200);
    assert.ok(orgMembers.json.members.some((m: any) => m.uid === ids.companyB));
    const orgSuspended = await api(adminToken, `/api/v1/admin/companies/${ids.orgB}/suspend`, {
      method: 'POST',
      body: { reason: 'Synthetic administrator journey suspension.' },
    });
    assert.equal(orgSuspended.status, 200);
    assert.equal(orgSuspended.json.organization.organizationStatus || orgSuspended.json.organization.status, 'suspended');
    const suspendedOrgWrite = await api(companyB, `/api/v1/companies/projects/${ids.projectId}`, {
      method: 'PATCH',
      body: { title: 'Suspended organization write attempt' },
    });
    assert.equal(suspendedOrgWrite.status, 403);
    assert.equal(suspendedOrgWrite.json.error.code, 'organization_suspended');
    const orgEvents = await api(adminToken, `/api/v1/admin/companies/${ids.orgB}/status-events`);
    assert.equal(orgEvents.status, 200);
    assert.ok(orgEvents.json.events.length >= 1);
    const orgReactivated = await api(adminToken, `/api/v1/admin/companies/${ids.orgB}/reactivate`, {
      method: 'POST',
      body: { reason: 'Synthetic administrator journey reactivation.' },
    });
    assert.equal(orgReactivated.status, 200);
    assert.equal(orgReactivated.json.organization.organizationStatus || orgReactivated.json.organization.status, 'active');
    const reactivatedOrgWrite = await api(companyB, `/api/v1/companies/projects/${ids.projectId}`, {
      method: 'PATCH',
      body: { title: 'Cross-tenant write attempt after reactivation' },
    });
    assert.equal(reactivatedOrgWrite.status, 403);
    assert.equal(reactivatedOrgWrite.json.error.code, 'forbidden_tenant');

    const logs = await api(adminToken, '/api/v1/admin/audit-logs?pageSize=100');
    assert.equal(logs.status, 200);
    assert.ok(logs.json.logs.some((l: any) => l.action === 'company_provisioned'));
    assert.ok(logs.json.logs.some((l: any) => l.action === 'qa_review_decision'));
    assert.ok(logs.json.logs.some((l: any) => l.action === 'account_suspended'));
    assert.ok(logs.json.logs.some((l: any) => l.action === 'account_reactivated'));
    assert.ok(logs.json.logs.some((l: any) => l.action === 'organization_suspended'));
    assert.ok(logs.json.logs.some((l: any) => l.action === 'organization_reactivated'));
    const filteredAudit = await api(adminToken, '/api/v1/admin/audit-logs?action=account_suspended&page=1&pageSize=1');
    assert.equal(filteredAudit.status, 200);
    assert.equal(filteredAudit.json.logs.length, 1);
    assert.equal(filteredAudit.json.logs[0].action, 'account_suspended');
    assert.ok(filteredAudit.json.total >= 1);

    const queue = await api(adminToken, '/api/v1/admin/verifications');
    assert.equal(queue.status, 200);
    const item = queue.json.verifications.find((v: any) => v.subjectId === ids.contributorA && v.subjectType === 'contributor_linkedin');
    assert.ok(item);
    const decide = await api(adminToken, `/api/v1/admin/verifications/${item.id}/decision`, {
      method: 'POST',
      body: { status: 'verified', reviewerNotes: 'Synthetic verification review.' },
    });
    assert.equal(decide.status, 200);
    assert.equal(decide.json.verification.status, 'verified');

    const settings = await api(adminToken, '/api/v1/admin/settings');
    assert.equal(settings.status, 200);
    assert.ok(settings.json.settings.platformName);

    const support = await api(adminToken, '/api/v1/admin/support-tickets');
    assert.equal(support.status, 200);
    const ticket = support.json.tickets.find((t: any) => t.subject === 'Synthetic support ticket');
    assert.ok(ticket);
    const adminReply = await api(adminToken, `/api/v1/admin/support-tickets/${ticket.id}/replies`, {
      method: 'POST',
      body: { body: 'Synthetic administrator reply.' },
    });
    assert.equal(adminReply.status, 201);
    assert.equal(adminReply.json.ticket.responses.length, 2);

    const finance = await api(adminToken, '/api/v1/admin/finance');
    assert.equal(finance.status, 200);
    assert.equal(finance.json.finance.summary.paymentProviderConfigured, false);
    assert.ok(Array.isArray(finance.json.finance.earnings));
  });
});
