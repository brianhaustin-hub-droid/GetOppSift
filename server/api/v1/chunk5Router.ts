import express, { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../../middleware/auth';
import { requireAuth, requireCompanyPermission, requireRole } from '../../middleware/auth';
import type { Opportunity } from '../../../src/types/opportunity';
import { CRM_PIPELINE_STAGES, VALIDATION_EVIDENCE_STAGES } from '../../../src/types/part5Commercial';
import {
  addPilotFeedback,
  addPilotMilestone,
  addPilotRisk,
  addReadinessReview,
  addRemediationTask,
  approveQuotation,
  assignPilotContributor,
  createCrmContact,
  createCrmFollowUp,
  createCrmNote,
  createCrmOpportunity,
  createCrmOrganization,
  createEvidence,
  createEvidenceClaim,
  createFundingReadinessReview,
  createInterview,
  createInvestor,
  createPilot,
  createQuotation,
  getPart5Workspace,
  getPilotLifecycle,
  listEligiblePilotContributors,
  listCrmNotes,
  listFundingReadinessReviews,
  listQuotationVersions,
  listReadinessLifecycle,
  removePilotContributor,
  resetDemoData,
  reviewPilot,
  updateCrmFollowUp,
  updateCrmOpportunity,
  updateEvidence,
  updateFundingReadinessReview,
  updateGovernanceDoc,
  updateInvestor,
  updatePilot,
  updatePilotMilestone,
  updatePilotRisk,
  updatePitchSection,
  updateQuotation,
  updateReadiness,
  updateRemediationTask,
  upsertScenario,
} from '../../repositories/supabasePart5Repository';
import {
  listContactSubmissions,
  reviewContactSubmission,
} from '../../repositories/supabaseContactRepository';
import { writeAudit } from '../../repositories/supabasePlatformRepository';
import {
  acceptTeamInvitation,
  addCompanySupportReply,
  assignTask,
  createCompanySupportTicket,
  createOpportunity,
  createTask,
  createTaskBatch,
  decideAssessmentAttempt,
  getAccountStatusEvents,
  grantAdminRole,
  isTrustedGrantAuthority,
  listAdminRoleUsers,
  listAdminAccounts,
  listAdminOrganizations,
  getAdminOrganization,
  getAdminOrganizationMembers,
  getOrganizationStatusEvents,
  reactivateAccount,
  reactivateOrganization,
  removeOrganizationMember,
  suspendAccount,
  suspendOrganization,
  transferOrganizationOwnership,
  listCompanySupportTickets,
  listOrganizationTasks,
  revokeAdminRole,
  revokeTeamInvitation,
  setOpportunityStatus,
  updateAssessmentStatus,
  updateCompanyBillingSettings,
  updateCompanySettings,
  updateDispute,
  updateInvoiceMetadata,
  updateOpportunity,
  updateOrganizationMember,
  updatePayoutStatus,
  updateSupportTicketStatus,
  updateTask,
  updateTaskBatch,
} from '../../repositories/supabaseCompanyAdminRepository';

const uuid = z.string().uuid();
const bool = z.boolean();
const optionalText = (max = 1000) => z.string().trim().max(max).optional().default('');

const managedPilotSchema = z.object({
  title: z.string().trim().min(4).max(160),
  clientOrganization: z.string().trim().min(2).max(140),
  primaryContact: optionalText(120),
  useCaseCategory: z.string().trim().min(2).max(120),
  modality: z.enum(['Text / Reasoning', 'Code', 'Multimodal', 'Audio / Speech', 'Finance / Business']),
  domainExpertise: z.array(z.string().trim().min(1)).default(['General AI Evaluation']),
  targetTaskCount: z.number().int().min(1).max(1000000),
  qaMode: z.enum(['single_review', 'double_review', 'consensus_review']),
  samplingRatePct: z.number().min(5).max(100),
  pricingModel: z.enum(['fixed_pilot', 'per_task', 'hourly_managed']),
  estimatedValueUsd: z.number().min(0).max(10000000),
  directCostBudgetUsd: z.number().min(0).max(10000000),
  deliverableFormat: z.enum(['JSONL + QA Summary', 'CSV + Rubric Matrix', 'Parquet + Audit Manifest']),
  stageNotes: optionalText(2000),
  objectives: optionalText(2000),
  scopeSummary: optionalText(2000),
  customerOrganizationId: uuid.nullable().optional(),
});

const interviewSchema = z.object({
  segmentId: z.string().trim().min(1),
  organizationType: z.string().trim().min(2).max(120),
  respondentRole: z.string().trim().min(2).max(120),
  region: z.string().trim().min(2).max(80),
  researchStatus: z.enum(['planned', 'scheduled', 'completed', 'synthesized']),
  consentRecorded: bool,
  interviewDate: optionalText(40),
  problemSeverity: z.enum(['low', 'moderate', 'high', 'critical']),
  willingnessToEvaluatePilot: z.enum(['undetermined', 'no', 'exploring', 'yes']),
  answers: z.object({
    currentWorkflow: optionalText(2000),
    qaBottlenecks: optionalText(2000),
    vendorFrustrations: optionalText(2000),
    domainExpertiseNeeds: optionalText(2000),
    securityRequirements: optionalText(2000),
    pricingSensitivity: optionalText(2000),
  }).default({ currentWorkflow: '', qaBottlenecks: '', vendorFrustrations: '', domainExpertiseNeeds: '', securityRequirements: '', pricingSensitivity: '' }),
  keyInsights: optionalText(2000),
});

const evidenceSchema = z.object({
  hypothesis: z.string().trim().min(5).max(500).optional(),
  segmentName: z.string().trim().min(2).max(140).optional(),
  stageIndex: z.number().int().min(0).max(VALIDATION_EVIDENCE_STAGES.length - 1),
  supportingNote: z.string().trim().min(8).max(2000),
  evidenceRef: z.string().trim().min(3).max(300),
});

const crmOrgSchema = z.object({
  name: z.string().trim().min(2).max(140),
  segment: z.string().trim().min(2).max(120),
  country: z.string().trim().min(2).max(80),
  website: optionalText(240),
  aiFocus: z.string().trim().min(2).max(240),
  notes: optionalText(2000),
});

const crmContactSchema = z.object({
  organizationId: uuid,
  fullName: z.string().trim().min(2).max(160),
  roleTitle: optionalText(120),
  email: z.union([z.string().trim().email().max(254), z.literal('')]).optional().default(''),
  channel: optionalText(120),
});

const crmNoteSchema = z.object({
  organizationId: uuid.nullable().optional(),
  opportunityId: uuid.nullable().optional(),
  noteType: z.enum(['internal_note', 'finding', 'relationship_history']).default('internal_note'),
  noteText: z.string().trim().min(3).max(4000),
}).refine((v) => Boolean(v.organizationId || v.opportunityId), { message: 'Organization or opportunity is required.' });

const crmOppSchema = z.object({
  organizationId: uuid,
  title: z.string().trim().min(3).max(160),
  stageIndex: z.number().int().min(0).max(CRM_PIPELINE_STAGES.length - 1).default(0),
  estimatedValueUsd: z.number().min(0).max(10000000).default(0),
  probabilityPct: z.number().min(0).max(100).default(10),
  nextAction: z.string().trim().min(2).max(300),
  owner: optionalText(120),
});

const quotationSchema = z.object({
  clientOrganization: z.string().trim().min(2).max(160),
  useCaseTitle: z.string().trim().min(3).max(180),
  currency: z.enum(['USD', 'EUR', 'GBP']),
  pricingModel: z.enum(['per_task', 'hourly', 'fixed_pilot']),
  taskVolume: z.number().min(1).max(10000000),
  estimatedMinutesPerTask: z.number().min(1).max(1440),
  billableRatePerUnit: z.number().min(0).max(10000000),
  setupFee: z.number().min(0).max(1000000).default(0),
  contributorRatePerHour: z.number().min(0).max(1000),
  qaOverheadPct: z.number().min(0).max(100),
  kycUnitsCount: z.number().min(0).max(100000).default(0),
  kycUnitCost: z.number().min(0).max(500).default(2.5),
  paymentFeePct: z.number().min(0).max(25).default(2.9),
  infraAndToolingFlat: z.number().min(0).max(1000000).default(0),
  targetGrossMarginFloorPct: z.number().min(0).max(95).default(35),
  timelineWeeks: z.number().min(1).max(52).default(4),
  deliverableFormat: z.string().trim().min(2).max(120).default('JSONL + QA Summary'),
});

const readinessItemSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: optionalText(2000),
  owner: optionalText(120),
  dueDate: optionalText(40),
});

const supportTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  category: z.enum(['assessment', 'account', 'project', 'task', 'compensation', 'verification', 'general']),
  description: z.string().trim().min(10).max(4000),
  attachmentNames: z.array(z.string().trim().max(160)).max(10).default([]),
});

const taskBatchSchema = z.object({
  projectId: uuid,
  title: z.string().trim().min(3).max(160),
  totalItems: z.number().int().min(0).max(10000000).default(0),
});

const taskSchema = z.object({
  projectId: uuid,
  batchId: uuid.nullable().optional(),
  title: z.string().trim().min(3).max(180),
  format: z.string().trim().min(2).max(80).default('ai_response_evaluation'),
  instructions: z.array(z.unknown()).max(50).optional().default([]),
  requiredSkills: z.array(z.string().trim().max(80)).max(20).optional().default([]),
  compensationModel: z.enum(['task_based', 'hourly']).optional(),
  compensationRate: z.number().min(0).max(100000).nullable().optional(),
  currency: z.string().trim().min(3).max(8).optional(),
  qualityCriteria: z.array(z.string().trim().max(160)).max(20).optional().default([]),
  estimatedMinutes: z.number().int().min(1).max(100000).nullable().optional(),
  deadlineAt: z.string().datetime().nullable().optional(),
});

const opportunitySchema = z.object({
  slug: z.string().trim().min(3).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(4).max(180),
  category: z.string().trim().min(2).max(100),
  expertiseAreas: z.array(z.string().trim().max(80)).max(20).default([]),
  description: z.string().trim().min(10).max(4000),
  responsibilities: z.array(z.string().trim().max(300)).max(30).default([]),
  requiredSkills: z.array(z.string().trim().max(80)).max(30).default([]),
  qualifications: z.array(z.string().trim().max(300)).max(30).default([]),
  experienceLevel: z.enum(['entry', 'intermediate', 'senior', 'specialist']).default('intermediate'),
  eligibleCountries: z.array(z.string().trim().max(80)).max(100).default([]),
  isRemote: z.boolean().default(true),
  compensationMin: z.number().min(0).max(10000000).nullable().default(null),
  compensationMax: z.number().min(0).max(10000000).nullable().default(null),
  currency: z.enum(['USD', 'EUR', 'GBP', 'CAD', 'AUD']).default('USD'),
  compensationModel: z.enum(['hourly', 'task_based']).default('task_based'),
  projectDuration: z.string().trim().max(120).nullable().default(null),
  timeCommitment: z.string().trim().max(120).nullable().default(null),
  applicationRequirements: z.array(z.string().trim().max(300)).max(20).default([]),
  assessmentRequirements: z.array(z.string().trim().max(300)).max(20).default([]),
});

function sendError(req: AuthenticatedRequest, res: Response, error: unknown) {
  const e = error as Error & { status?: number; code?: string };
  const status = e.status || 500;
  const code = e.code || (status === 403 ? 'forbidden' : status === 404 ? 'not_found' : status === 409 ? 'conflict' : 'persistence_error');
  res.status(status).json({
    ok: false,
    requestId: req.requestId,
    error: { code, message: status >= 500 ? 'The persistent backend could not complete this request.' : e.message },
  });
}

function validation(req: AuthenticatedRequest, res: Response, details: unknown) {
  res.status(400).json({
    ok: false,
    requestId: req.requestId,
    error: { code: 'validation_error', message: 'Please review the submitted fields and correct any invalid inputs.', details },
  });
}

function opportunityFromInput(uid: string, data: z.infer<typeof opportunitySchema>): Opportunity {
  return {
    id: '',
    slug: data.slug,
    title: data.title,
    category: data.category,
    expertiseAreas: data.expertiseAreas,
    description: data.description,
    responsibilities: data.responsibilities,
    requiredSkills: data.requiredSkills,
    qualifications: data.qualifications,
    experienceLevel: data.experienceLevel,
    eligibleCountries: data.eligibleCountries,
    isRemote: data.isRemote,
    compensationMin: data.compensationMin,
    compensationMax: data.compensationMax,
    currency: data.currency,
    compensationModel: data.compensationModel,
    projectDuration: data.projectDuration,
    timeCommitment: data.timeCommitment,
    applicationRequirements: data.applicationRequirements,
    assessmentRequirements: data.assessmentRequirements,
    publicationStatus: 'draft',
    publishedAt: '',
    updatedAt: new Date().toISOString(),
    createdBy: uid,
  } as Opportunity;
}

/**
 * Persistent Chunk 5 routes: remaining Part 5 commercial workflows plus
 * company task/support/team/settings and privileged admin workflows.
 * Supabase sessions only; preview sessions keep the existing memory routes.
 */
export function createChunk5PersistentRouter() {
  const router = express.Router();

  router.use((req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (req.auth?.authSource === 'supabase' || req.authFailure) {
      next();
      return;
    }
    next('router');
  });

  // Block writes when the caller's organization is suspended (persistent sessions).
  router.use(async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') { next(); return; }
    if (req.auth?.role === 'admin') { next(); return; }
    const orgId = req.auth?.organizationId;
    if (!orgId) { next(); return; }
    try {
      const org = await getAdminOrganization(orgId);
      if ((org.organizationStatus || org.status) === 'suspended') {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'organization_suspended', message: 'This organization is suspended and cannot perform this action.' } });
        return;
      }
    } catch {
      // fall through
    }
    next();
  });

  router.use('/admin', requireAuth, requireRole('admin'));

  // -------------------------------------------------------------------------
  // Admin Part 5: CRM & discovery
  // -------------------------------------------------------------------------

  router.get('/admin/part5/workspace', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, workspace: await getPart5Workspace() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/reset-demo', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, workspace: await resetDemoData(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/discovery/interviews', async (req: AuthenticatedRequest, res) => {
    const parsed = interviewSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, interview: await createInterview(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/discovery/evidence', async (req: AuthenticatedRequest, res) => {
    const parsed = evidenceSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, evidence: await createEvidence(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/discovery/evidence/:id', async (req: AuthenticatedRequest, res) => {
    const parsed = evidenceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: { code: 'evidence_documentation_required', message: 'Advancing validation evidence requires supporting note (8+ chars) and source reference (3+ chars).' } });
      return;
    }
    try {
      res.json({ ok: true, requestId: req.requestId, evidence: await updateEvidence(req.auth!.uid, req.params.id, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/crm/organizations', async (req: AuthenticatedRequest, res) => {
    const parsed = crmOrgSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, organization: await createCrmOrganization(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/crm/contacts', async (req: AuthenticatedRequest, res) => {
    const parsed = crmContactSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, contact: await createCrmContact(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/part5/crm/notes', async (req: AuthenticatedRequest, res) => {
    try {
      const notes = await listCrmNotes({
        organizationId: typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined,
        opportunityId: typeof req.query.opportunityId === 'string' ? req.query.opportunityId : undefined,
      });
      res.json({ ok: true, requestId: req.requestId, notes });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/crm/notes', async (req: AuthenticatedRequest, res) => {
    const parsed = crmNoteSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, note: await createCrmNote(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/crm/opportunities', async (req: AuthenticatedRequest, res) => {
    const parsed = crmOppSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, opportunity: await createCrmOpportunity(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/crm/opportunities/:id', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, opportunity: await updateCrmOpportunity(req.auth!.uid, req.params.id, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/crm/followups', async (req: AuthenticatedRequest, res) => {
    const schema = z.object({ opportunityId: uuid, dueDate: optionalText(40), taskSummary: z.string().trim().min(3).max(400) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, followUp: await createCrmFollowUp(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/crm/followups/:id', async (req: AuthenticatedRequest, res) => {
    const schema = z.object({ completed: bool.optional(), taskSummary: z.string().trim().min(3).max(400).optional(), dueDate: optionalText(40).optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, followUp: await updateCrmFollowUp(req.auth!.uid, req.params.id, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Admin Part 5: managed pilots and lifecycle
  // -------------------------------------------------------------------------

  router.post('/admin/part5/managed-pilots', async (req: AuthenticatedRequest, res) => {
    const parsed = managedPilotSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, pilot: await createPilot(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/part5/managed-pilots/:pilotId', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, lifecycle: await getPilotLifecycle(req.params.pilotId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/part5/contributors', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, contributors: await listEligiblePilotContributors() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/managed-pilots/:pilotId', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, pilot: await updatePilot(req.auth!.uid, req.params.pilotId, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/managed-pilots/:pilotId/milestones', async (req: AuthenticatedRequest, res) => {
    const parsed = readinessItemSchema.extend({ sortOrder: z.number().int().min(0).max(999).optional() }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, milestone: await addPilotMilestone(req.auth!.uid, req.params.pilotId, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/managed-pilots/:pilotId/milestones/:milestoneId', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, milestone: await updatePilotMilestone(req.auth!.uid, req.params.pilotId, req.params.milestoneId, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/managed-pilots/:pilotId/contributors', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ contributorId: uuid, roleLabel: optionalText(120) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, contributor: await assignPilotContributor(req.auth!.uid, req.params.pilotId, parsed.data.contributorId, parsed.data.roleLabel) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.delete('/admin/part5/managed-pilots/:pilotId/contributors/:contributorId', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, contributor: await removePilotContributor(req.auth!.uid, req.params.pilotId, req.params.contributorId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/managed-pilots/:pilotId/risks', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      title: z.string().trim().min(3).max(200),
      description: optionalText(2000),
      severity: z.enum(['low', 'moderate', 'high', 'critical']).default('moderate'),
      isBlocker: bool.default(false),
      owner: optionalText(120),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, risk: await addPilotRisk(req.auth!.uid, req.params.pilotId, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/managed-pilots/:pilotId/risks/:riskId', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, risk: await updatePilotRisk(req.auth!.uid, req.params.pilotId, req.params.riskId, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/managed-pilots/:pilotId/feedback', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      rating: z.number().int().min(1).max(5),
      feedback: optionalText(4000),
      submittedByLabel: optionalText(160),
      sourceLabel: optionalText(80),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, feedback: await addPilotFeedback(req.auth!.uid, req.params.pilotId, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/managed-pilots/:pilotId/reviews', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      action: z.enum(['submitted', 'approved', 'changes_requested', 'closed']),
      notes: optionalText(2000),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, review: await reviewPilot(req.auth!.uid, req.params.pilotId, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Admin Part 5: quotations, scenarios, funding and readiness
  // -------------------------------------------------------------------------

  router.post('/admin/part5/commercial/quotations', async (req: AuthenticatedRequest, res) => {
    const parsed = quotationSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, quotation: await createQuotation(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/commercial/quotations/:id', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, quotation: await updateQuotation(req.auth!.uid, req.params.id, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/commercial/quotations/:id/approve', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, quotation: await approveQuotation(req.auth!.uid, req.params.id) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/part5/commercial/quotations/:id/versions', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, versions: await listQuotationVersions(req.params.id) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.put('/admin/part5/financial-scenarios/:scenarioId', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, scenario: await upsertScenario(req.auth!.uid, req.params.scenarioId, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/part5/funding-readiness', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, assessments: await listFundingReadinessReviews() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/funding-readiness', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      scenarioId: z.string().trim().min(1).max(60).nullable().optional(),
      title: z.string().trim().min(3).max(200),
      requirementsSummary: optionalText(4000),
      internalNotes: optionalText(4000),
      checklist: z.array(z.object({ label: z.string().trim().min(1).max(200), completed: bool, evidenceRef: optionalText(300) })).max(50).optional().default([]),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, assessment: await createFundingReadinessReview(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/funding-readiness/:id', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, assessment: await updateFundingReadinessReview(req.auth!.uid, req.params.id, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/enterprise-readiness/:id', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, item: await updateReadiness(req.auth!.uid, req.params.id, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/enterprise-readiness/:readinessId/remediation-tasks', async (req: AuthenticatedRequest, res) => {
    const parsed = readinessItemSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, task: await addRemediationTask(req.auth!.uid, req.params.readinessId, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/remediation-tasks/:id', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, task: await updateRemediationTask(req.auth!.uid, req.params.id, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/enterprise-readiness/:readinessId/reviews', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ action: z.enum(['reviewed', 'approved', 'rejected']), notes: optionalText(2000) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, review: await addReadinessReview(req.auth!.uid, req.params.readinessId, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/part5/readiness-lifecycle', async (req: AuthenticatedRequest, res) => {
    try {
      const readinessId = typeof req.query.readinessId === 'string' ? req.query.readinessId : undefined;
      res.json({ ok: true, requestId: req.requestId, ...(await listReadinessLifecycle(readinessId)) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/data-room/:id', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, document: await updateGovernanceDoc(req.auth!.uid, req.params.id, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/pitch-deck/:id', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, slide: await updatePitchSection(req.auth!.uid, req.params.id, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/evidence-claims', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      claimText: z.string().trim().min(5).max(1000),
      category: z.enum(['Product', 'Architecture', 'Commercial', 'Market', 'Financial']).default('Product'),
      classification: z.enum(['Verified Fact', 'Modeled Estimate', 'Planning Assumption', 'Roadmap Item', 'Unknown / Pending']).default('Planning Assumption'),
      confidence: z.enum(['High', 'Medium', 'Low']).default('Medium'),
      sourceRef: optionalText(200),
      approvedForExternal: bool.default(false),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, claim: await createEvidenceClaim(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/part5/investors', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      fundName: z.string().trim().min(2).max(160),
      partnerName: optionalText(160),
      website: optionalText(240),
      thesis: optionalText(2000),
      followUpDate: optionalText(40),
      nextAction: optionalText(300),
      notes: optionalText(2000),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, investor: await createInvestor(req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/part5/investors/:id', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, investor: await updateInvestor(req.auth!.uid, req.params.id, req.body as Record<string, unknown>) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Admin: roles, assessments, opportunities, payouts, disputes, support
  // -------------------------------------------------------------------------

  router.get('/admin/roles', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({
        ok: true,
        requestId: req.requestId,
        users: await listAdminRoleUsers(),
        grantAuthorityAvailable: isTrustedGrantAuthority(req.auth!.uid, req.auth!.email),
      });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/roles/:uid/grant', async (req: AuthenticatedRequest, res) => {
    try {
      res.status(201).json({ ok: true, requestId: req.requestId, user: await grantAdminRole(req.params.uid, req.auth!.uid, req.auth!.email) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.delete('/admin/roles/:uid', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, user: await revokeAdminRole(req.params.uid, req.auth!.uid, req.auth!.email) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/accounts', async (req: AuthenticatedRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const accountType = typeof req.query.accountType === 'string' ? req.query.accountType : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      res.json({ ok: true, requestId: req.requestId, users: await listAdminAccounts({ q, accountType, status }) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/accounts/:uid/status-events', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, events: await getAccountStatusEvents(req.params.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/accounts/:uid/suspend', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, user: await suspendAccount(req.params.uid, req.auth!.uid, req.auth!.email, parsed.data.reason) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/accounts/:uid/reactivate', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, user: await reactivateAccount(req.params.uid, req.auth!.uid, req.auth!.email, parsed.data.reason) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/organizations', async (req: AuthenticatedRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      res.json({ ok: true, requestId: req.requestId, organizations: await listAdminOrganizations({ q, status }) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/companies', async (req: AuthenticatedRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const orgs = await listAdminOrganizations({ q, status });
      res.json({ ok: true, requestId: req.requestId, companies: orgs, organizations: orgs });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/companies/:orgId', async (req: AuthenticatedRequest, res) => {
    try {
      const org = await getAdminOrganization(req.params.orgId);
      const members = await getAdminOrganizationMembers(req.params.orgId);
      res.json({ ok: true, requestId: req.requestId, company: org, organization: org, members });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/companies/:orgId/status-events', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, events: await getOrganizationStatusEvents(req.params.orgId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/companies/:orgId/members', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, members: await getAdminOrganizationMembers(req.params.orgId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/companies/:orgId/suspend', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const org = await suspendOrganization(req.params.orgId, req.auth!.uid, req.auth!.email, parsed.data.reason);
      res.json({ ok: true, requestId: req.requestId, company: org, organization: org });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/companies/:orgId/reactivate', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const org = await reactivateOrganization(req.params.orgId, req.auth!.uid, req.auth!.email, parsed.data.reason);
      res.json({ ok: true, requestId: req.requestId, company: org, organization: org });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/assessments/:id/status', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ status: z.enum(['published', 'archived']) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, assessment: await updateAssessmentStatus(req.params.id, req.auth!.uid, parsed.data.status) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/assessment-attempts/:attemptId/decision', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      outcome: z.enum(['passed', 'not_passed']),
      feedback: z.string().trim().min(3).max(2000),
      retakeEligible: bool.default(false),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, result: await decideAssessmentAttempt(req.params.attemptId, req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/opportunities', async (req: AuthenticatedRequest, res) => {
    const parsed = opportunitySchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const opportunity = await createOpportunity(req.auth!.uid, opportunityFromInput(req.auth!.uid, parsed.data));
      res.status(201).json({ ok: true, requestId: req.requestId, opportunity });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/opportunities/:id', async (req: AuthenticatedRequest, res) => {
    const parsed = opportunitySchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const opportunity = await updateOpportunity(req.auth!.uid, req.params.id, opportunityFromInput(req.auth!.uid, parsed.data));
      res.json({ ok: true, requestId: req.requestId, opportunity });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/opportunities/:id/status', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ status: z.enum(['draft', 'pending_approval', 'published', 'archived']) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, opportunity: await setOpportunityStatus(req.auth!.uid, req.params.id, parsed.data.status) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/payouts/:id/status', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ status: z.string().trim().min(2).max(40), note: z.string().trim().min(3).max(1000) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, payout: await updatePayoutStatus(req.params.id, req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/disputes/:id', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      status: z.enum(['investigating', 'resolved', 'closed']),
      resolutionNotes: optionalText(2000),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, dispute: await updateDispute(req.params.id, req.auth!.uid, parsed.data) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/support-tickets/:id/status', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ status: z.enum(['in_review', 'resolved']) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      res.json({ ok: true, requestId: req.requestId, ticket: await updateSupportTicketStatus(req.params.id, req.auth!.uid, parsed.data.status) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Admin: public contact submissions review
  // -------------------------------------------------------------------------

  router.get('/admin/contact-submissions', async (req: AuthenticatedRequest, res) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const submissions = await listContactSubmissions({ status });
      res.json({ ok: true, requestId: req.requestId, submissions });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/contact-submissions/:id', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({
      status: z.enum(['reviewed', 'closed']),
      expectedUpdatedAt: z.string().optional(),
    }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const result = await reviewContactSubmission(
        req.params.id,
        parsed.data.status,
        { id: req.auth!.uid, email: req.auth!.email, role: req.auth!.role },
        parsed.data.expectedUpdatedAt,
        req.requestId,
      );
      res.json({ ok: true, requestId: req.requestId, submission: result.submission });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/contact-submissions/:id/reopen', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ expectedUpdatedAt: z.string().optional() }).safeParse(req.body ?? {});
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const result = await reviewContactSubmission(
        req.params.id,
        'new',
        { id: req.auth!.uid, email: req.auth!.email, role: req.auth!.role },
        parsed.data.expectedUpdatedAt,
        req.requestId,
      );
      res.json({ ok: true, requestId: req.requestId, submission: result.submission });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Company: task authoring, support, settings, team and billing metadata
  // -------------------------------------------------------------------------

  router.post(
    '/companies/tasks/batches',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = taskBatchSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        res.status(201).json({ ok: true, requestId: req.requestId, batch: await createTaskBatch(req.auth!.organizationId!, req.auth!.uid, parsed.data) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.patch(
    '/companies/tasks/batches/:batchId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, batch: await updateTaskBatch(req.auth!.organizationId!, req.params.batchId, req.auth!.uid, req.body as Record<string, unknown>) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/tasks',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
        res.json({ ok: true, requestId: req.requestId, tasks: await listOrganizationTasks(req.auth!.organizationId!, projectId) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/tasks',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = taskSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        res.status(201).json({ ok: true, requestId: req.requestId, task: await createTask(req.auth!.organizationId!, req.auth!.uid, parsed.data) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.patch(
    '/companies/tasks/:taskId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, task: await updateTask(req.auth!.organizationId!, req.params.taskId, req.auth!.uid, req.body as Record<string, unknown>) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/tasks/:taskId/assign',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = z.object({ contributorId: uuid }).safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        res.status(201).json({ ok: true, requestId: req.requestId, assignment: await assignTask(req.auth!.organizationId!, req.params.taskId, req.auth!.uid, parsed.data.contributorId) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/support',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, tickets: await listCompanySupportTickets(req.auth!.organizationId!, req.auth!.uid) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/support',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = supportTicketSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        res.status(201).json({ ok: true, requestId: req.requestId, ticket: await createCompanySupportTicket(req.auth!.organizationId!, req.auth!.uid, parsed.data) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/support/:ticketId/replies',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = z.object({ body: z.string().trim().min(1).max(4000) }).safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        const ticket = await addCompanySupportReply(req.auth!.organizationId!, req.params.ticketId, req.auth!.uid, `${req.auth!.displayName} (Company)`, parsed.data.body);
        res.status(201).json({ ok: true, requestId: req.requestId, ticket });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.patch(
    '/companies/settings',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, ...(await updateCompanySettings(req.auth!.organizationId!, req.auth!.uid, req.body as Record<string, unknown>)) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.patch(
    '/companies/team/members/:memberId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = z.object({
        role: z.enum(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']).optional(),
        status: z.enum(['active', 'suspended']).optional(),
      }).safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        res.json({ ok: true, requestId: req.requestId, member: await updateOrganizationMember(req.auth!.organizationId!, req.params.memberId, req.auth!.uid, parsed.data) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.delete(
    '/companies/team/members/:memberId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const result = await removeOrganizationMember(req.auth!.organizationId!, req.params.memberId, req.auth!.uid);
        res.json({ ok: true, requestId: req.requestId, ...result });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/team/members/:memberId/transfer-ownership',
    requireAuth,
    requireCompanyPermission(['owner']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const result = await transferOrganizationOwnership(req.auth!.organizationId!, req.params.memberId, req.auth!.uid);
        res.json({ ok: true, requestId: req.requestId, ...result });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/team/invitations/:invitationId/revoke',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, invitation: await revokeTeamInvitation(req.auth!.organizationId!, req.params.invitationId, req.auth!.uid) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post('/companies/team/invitations/:invitationId/accept', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, ...(await acceptTeamInvitation(req.params.invitationId, req.auth!.uid, req.auth!.email)) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch(
    '/companies/billing/settings',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'billing_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = z.object({
        billingContactEmail: z.string().trim().email().max(254).optional(),
        billingCurrency: z.enum(['USD', 'EUR', 'GBP', 'CAD', 'AUD']).optional(),
        purchaseOrderRequired: bool.optional(),
        invoiceNotes: optionalText(500).optional(),
        taxReference: optionalText(100).optional(),
      }).safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        res.json({ ok: true, requestId: req.requestId, ...(await updateCompanyBillingSettings(req.auth!.organizationId!, req.auth!.uid, parsed.data)) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.patch(
    '/companies/invoices/:invoiceId/metadata',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'billing_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = z.object({
        purchaseOrderNumber: optionalText(80),
        costCenter: optionalText(80),
        notes: optionalText(500),
      }).safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        res.json({ ok: true, requestId: req.requestId, invoice: await updateInvoiceMetadata(req.auth!.organizationId!, req.params.invoiceId, req.auth!.uid, parsed.data) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  return router;
}

