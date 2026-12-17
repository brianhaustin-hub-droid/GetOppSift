import crypto from 'node:crypto';
import express, { Response } from 'express';
import { z } from 'zod';
import { VALIDATION_EVIDENCE_STAGES, CRM_PIPELINE_STAGES, MANAGED_PILOT_STAGES } from '../../../src/types/part5Commercial';
import type { AuthenticatedRequest } from '../../middleware/auth';
import { getPlatformStore, recordAuditEvent } from '../../repositories/devMemoryStore';
import { getPart5CommercialStore, resetPart5DemoData } from '../../repositories/part5CommercialStore';

const managedPilotCreateSchema = z.object({
  title: z.string().trim().min(4).max(160),
  clientOrganization: z.string().trim().min(2).max(140),
  primaryContact: z.string().trim().max(120).optional().default(''),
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
  stageNotes: z.string().trim().max(2000).optional().default(''),
});

const interviewCreateSchema = z.object({
  segmentId: z.string().trim().min(1),
  organizationType: z.string().trim().min(2).max(120),
  respondentRole: z.string().trim().min(2).max(120),
  region: z.string().trim().min(2).max(80),
  researchStatus: z.enum(['planned', 'scheduled', 'completed', 'synthesized']),
  consentRecorded: z.boolean(),
  interviewDate: z.string().trim().max(40).default(''),
  problemSeverity: z.enum(['low', 'moderate', 'high', 'critical']),
  willingnessToEvaluatePilot: z.enum(['undetermined', 'no', 'exploring', 'yes']),
  answers: z.object({
    currentWorkflow: z.string().trim().max(2000).default(''),
    qaBottlenecks: z.string().trim().max(2000).default(''),
    vendorFrustrations: z.string().trim().max(2000).default(''),
    domainExpertiseNeeds: z.string().trim().max(2000).default(''),
    securityRequirements: z.string().trim().max(2000).default(''),
    pricingSensitivity: z.string().trim().max(2000).default(''),
  }),
  keyInsights: z.string().trim().max(2000).default(''),
});

const evidenceAdvanceSchema = z.object({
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
  website: z.string().trim().max(240).optional().default(''),
  aiFocus: z.string().trim().min(2).max(240),
  notes: z.string().trim().max(2000).optional().default(''),
});

const crmOppSchema = z.object({
  organizationId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(160),
  stageIndex: z.number().int().min(0).max(CRM_PIPELINE_STAGES.length - 1).default(0),
  estimatedValueUsd: z.number().min(0).max(10000000).default(0),
  probabilityPct: z.number().min(0).max(100).default(10),
  nextAction: z.string().trim().min(2).max(300),
  owner: z.string().trim().max(120).optional().default('Founder'),
});

const quotationCreateSchema = z.object({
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

export function createPart5AdminCommercialRouter() {
  const router = express.Router();
  const part5 = getPart5CommercialStore();
  const platformStore = getPlatformStore();

  function validationFail(req: AuthenticatedRequest, res: Response, details: unknown) {
    res.status(400).json({
      ok: false,
      requestId: req.requestId,
      error: {
        code: 'validation_error',
        message: 'Please correct highlighted commercial validation fields.',
        details,
      },
    });
  }

  // Master workspace payload for Admin Part 5 UIs
  router.get('/workspace', (req: AuthenticatedRequest, res) => {
    res.json({ ok: true, requestId: req.requestId, workspace: part5 });
  });

  // Reset synthetic demo without touching any non-demo real/test records
  router.post('/reset-demo', (req: AuthenticatedRequest, res) => {
    const updated = resetPart5DemoData();
    recordAuditEvent(platformStore, {
      actorUid: req.auth!.uid,
      actorEmail: req.auth!.email,
      actorRole: 'admin',
      action: 'part5_demo_reset',
      targetType: 'synthetic_demo',
      targetId: 'pilot-demo-synthetic-01',
      summary: 'Reset synthetic demonstration pilot and 10 watermarked sample deliverables',
      requestId: req.requestId,
    });
    res.json({ ok: true, requestId: req.requestId, workspace: updated });
  });

  // 12-stage Managed Pilots
  router.post('/managed-pilots', (req: AuthenticatedRequest, res) => {
    const parsed = managedPilotCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      validationFail(req, res, parsed.error.flatten());
      return;
    }
    const now = new Date().toISOString();
    const record = {
      id: `pilot-${crypto.randomBytes(4).toString('hex')}`,
      isSyntheticDemo: false,
      bannerLabel: 'INTERNAL PILOT PLANNING RECORD — DEVELOPMENT MEMORY ONLY',
      ...parsed.data,
      completedTaskCount: 0,
      reviewerAgreementPct: null,
      revisionCount: 0,
      stageIndex: 0,
      closeoutSummary: '',
      linkedDeliverableSlugs: [],
      createdAt: now,
      updatedAt: now,
    };
    part5.managedPilots.unshift(record);
    recordAuditEvent(platformStore, {
      actorUid: req.auth!.uid,
      actorEmail: req.auth!.email,
      actorRole: 'admin',
      action: 'managed_pilot_created',
      targetType: 'managed_pilot',
      targetId: record.id,
      summary: `Created managed pilot plan "${record.title}"`,
      requestId: req.requestId,
    });
    res.status(201).json({ ok: true, requestId: req.requestId, pilot: record });
  });

  router.patch('/managed-pilots/:pilotId', (req: AuthenticatedRequest, res) => {
    const pilot = part5.managedPilots.find((p) => p.id === req.params.pilotId);
    if (!pilot) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Managed pilot not found.' } });
      return;
    }
    const stageIndex = Number(req.body?.stageIndex);
    if (!Number.isNaN(stageIndex)) {
      if (stageIndex < 0 || stageIndex >= MANAGED_PILOT_STAGES.length) {
        res.status(400).json({ ok: false, error: { code: 'invalid_stage', message: 'Stage index out of range (0-11).' } });
        return;
      }
      pilot.stageIndex = stageIndex;
    }
    if (typeof req.body?.stageNotes === 'string') {
      pilot.stageNotes = req.body.stageNotes.trim().slice(0, 2000);
    }
    if (typeof req.body?.closeoutSummary === 'string') {
      pilot.closeoutSummary = req.body.closeoutSummary.trim().slice(0, 2000);
    }
    pilot.updatedAt = new Date().toISOString();
    res.json({ ok: true, requestId: req.requestId, pilot });
  });

  // Customer Discovery & Gated Evidence
  router.post('/discovery/interviews', (req: AuthenticatedRequest, res) => {
    const parsed = interviewCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      validationFail(req, res, parsed.error.flatten());
      return;
    }
    const item = {
      id: `intv-${crypto.randomBytes(4).toString('hex')}`,
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    part5.interviews.unshift(item);
    res.status(201).json({ ok: true, requestId: req.requestId, interview: item });
  });

  router.post('/discovery/evidence', (req: AuthenticatedRequest, res) => {
    const parsed = evidenceAdvanceSchema.safeParse(req.body);
    if (!parsed.success) {
      validationFail(req, res, parsed.error.flatten());
      return;
    }
    const item = {
      id: `val-${crypto.randomBytes(4).toString('hex')}`,
      hypothesis: parsed.data.hypothesis || 'Commercial validation milestone',
      segmentName: parsed.data.segmentName || 'Enterprise AI Product Teams',
      stageIndex: parsed.data.stageIndex,
      supportingNote: parsed.data.supportingNote,
      evidenceRef: parsed.data.evidenceRef,
      updatedAt: new Date().toISOString(),
    };
    part5.validationEvidence.unshift(item);
    res.status(201).json({ ok: true, requestId: req.requestId, evidence: item });
  });

  router.patch('/discovery/evidence/:id', (req: AuthenticatedRequest, res) => {
    const item = part5.validationEvidence.find((e) => e.id === req.params.id);
    if (!item) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Evidence item missing.' } });
      return;
    }
    const parsed = evidenceAdvanceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: {
          code: 'evidence_documentation_required',
          message: 'Advancing validation evidence requires supporting note (8+ chars) and source reference (3+ chars).',
        },
      });
      return;
    }
    item.stageIndex = parsed.data.stageIndex;
    item.supportingNote = parsed.data.supportingNote;
    item.evidenceRef = parsed.data.evidenceRef;
    item.updatedAt = new Date().toISOString();
    res.json({ ok: true, requestId: req.requestId, evidence: item });
  });

  // Enterprise CRM
  router.post('/crm/organizations', (req: AuthenticatedRequest, res) => {
    const parsed = crmOrgSchema.safeParse(req.body);
    if (!parsed.success) {
      validationFail(req, res, parsed.error.flatten());
      return;
    }
    const org = {
      id: `crm-org-${crypto.randomBytes(4).toString('hex')}`,
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    part5.crmOrganizations.unshift(org);
    res.status(201).json({ ok: true, requestId: req.requestId, organization: org });
  });

  router.post('/crm/opportunities', (req: AuthenticatedRequest, res) => {
    const parsed = crmOppSchema.safeParse(req.body);
    if (!parsed.success) {
      validationFail(req, res, parsed.error.flatten());
      return;
    }
    const orgExists = part5.crmOrganizations.some((o) => o.id === parsed.data.organizationId);
    if (!orgExists) {
      res.status(404).json({ ok: false, error: { code: 'org_not_found', message: 'Select an existing CRM organization.' } });
      return;
    }
    const opp = {
      id: `crm-opp-${crypto.randomBytes(4).toString('hex')}`,
      ...parsed.data,
      outcome: 'open' as const,
      updatedAt: new Date().toISOString(),
    };
    part5.crmOpportunities.unshift(opp);
    res.status(201).json({ ok: true, requestId: req.requestId, opportunity: opp });
  });

  router.patch('/crm/opportunities/:id', (req: AuthenticatedRequest, res) => {
    const opp = part5.crmOpportunities.find((o) => o.id === req.params.id);
    if (!opp) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Opportunity not found.' } });
      return;
    }
    const stageIndex = Number(req.body?.stageIndex);
    if (!Number.isNaN(stageIndex) && stageIndex >= 0 && stageIndex < CRM_PIPELINE_STAGES.length) {
      opp.stageIndex = stageIndex;
    }
    if (req.body?.outcome === 'open' || req.body?.outcome === 'won' || req.body?.outcome === 'closed_lost') {
      opp.outcome = req.body.outcome;
    }
    if (typeof req.body?.nextAction === 'string' && req.body.nextAction.trim()) {
      opp.nextAction = req.body.nextAction.trim().slice(0, 300);
    }
    opp.updatedAt = new Date().toISOString();
    res.json({ ok: true, requestId: req.requestId, opportunity: opp });
  });

  router.post('/crm/followups', (req: AuthenticatedRequest, res) => {
    const oppId = typeof req.body?.opportunityId === 'string' ? req.body.opportunityId.trim() : '';
    const dueDate = typeof req.body?.dueDate === 'string' ? req.body.dueDate.trim() : '';
    const taskSummary = typeof req.body?.taskSummary === 'string' ? req.body.taskSummary.trim() : '';
    if (!oppId || taskSummary.length < 3) {
      res.status(400).json({ ok: false, error: { code: 'validation_error', message: 'Provide opportunity and follow-up summary.' } });
      return;
    }
    const fu = {
      id: `fu-${crypto.randomBytes(3).toString('hex')}`,
      opportunityId: oppId,
      dueDate: dueDate || 'TBD',
      taskSummary,
      completed: false,
    };
    part5.crmFollowUps.unshift(fu);
    res.status(201).json({ ok: true, requestId: req.requestId, followUp: fu });
  });

  // Commercial Quotations
  router.post('/commercial/quotations', (req: AuthenticatedRequest, res) => {
    const parsed = quotationCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      validationFail(req, res, parsed.error.flatten());
      return;
    }
    const now = new Date().toISOString();
    const quote = {
      id: `quote-${crypto.randomBytes(4).toString('hex')}`,
      quotationCode: `OPP-DRAFT-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      status: 'draft_quotation' as const,
      disclaimer: 'DRAFT QUOTATION / PROPOSAL PREVIEW — NOT A SIGNED CONTRACT OR TAX INVOICE' as const,
      ...parsed.data,
      legalChecklist: {
        msaReviewed: false,
        dpaReviewed: false,
        ipClauseConfirmed: false,
        paymentTermsConfirmed: false,
      },
      createdAt: now,
      updatedAt: now,
    };
    part5.quotations.unshift(quote);
    recordAuditEvent(platformStore, {
      actorUid: req.auth!.uid,
      actorEmail: req.auth!.email,
      actorRole: 'admin',
      action: 'commercial_quotation_drafted',
      targetType: 'quotation',
      targetId: quote.id,
      summary: `Created draft quotation ${quote.quotationCode} for ${quote.clientOrganization}`,
      requestId: req.requestId,
    });
    res.status(201).json({ ok: true, requestId: req.requestId, quotation: quote });
  });

  router.patch('/commercial/quotations/:id', (req: AuthenticatedRequest, res) => {
    const quote = part5.quotations.find((q) => q.id === req.params.id);
    if (!quote) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Quotation not found.' } });
      return;
    }
    if (
      req.body?.status === 'draft_quotation' ||
      req.body?.status === 'proposal_preview' ||
      req.body?.status === 'internal_review'
    ) {
      quote.status = req.body.status;
    }
    if (req.body?.legalChecklist && typeof req.body.legalChecklist === 'object') {
      quote.legalChecklist = {
        msaReviewed: Boolean(req.body.legalChecklist.msaReviewed),
        dpaReviewed: Boolean(req.body.legalChecklist.dpaReviewed),
        ipClauseConfirmed: Boolean(req.body.legalChecklist.ipClauseConfirmed),
        paymentTermsConfirmed: Boolean(req.body.legalChecklist.paymentTermsConfirmed),
      };
    }
    quote.updatedAt = new Date().toISOString();
    res.json({ ok: true, requestId: req.requestId, quotation: quote });
  });

  // Financial Scenarios (server-persisted during dev session)
  router.put('/financial-scenarios/:scenarioId', (req: AuthenticatedRequest, res) => {
    const idx = part5.financialScenarios.findIndex((s) => s.id === req.params.scenarioId);
    if (idx < 0) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Scenario not found.' } });
      return;
    }
    const existing = part5.financialScenarios[idx];
    const body = req.body || {};
    const clampNonNeg = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;

    const updated = {
      ...existing,
      currency:
        body.currency === 'USD' || body.currency === 'EUR' || body.currency === 'GBP'
          ? body.currency
          : existing.currency,
      fxToUsdRate: clampNonNeg(body.fxToUsdRate, existing.fxToUsdRate) || 1,
      revenue: { ...existing.revenue, ...(body.revenue || {}) },
      directCosts: { ...existing.directCosts, ...(body.directCosts || {}) },
      opex: { ...existing.opex, ...(body.opex || {}) },
      useOfFunds: { ...existing.useOfFunds, ...(body.useOfFunds || {}) },
      updatedAt: new Date().toISOString(),
    };
    part5.financialScenarios[idx] = updated;
    res.json({ ok: true, requestId: req.requestId, scenario: updated });
  });

  // Enterprise Readiness 17-topic tracker
  router.patch('/enterprise-readiness/:id', (req: AuthenticatedRequest, res) => {
    const item = part5.enterpriseReadiness.find((r) => r.id === req.params.id);
    if (!item) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Readiness item missing.' } });
      return;
    }
    const allowedStatuses = new Set([
      'not_started',
      'policy_drafted',
      'intended_architecture',
      'internally_tested',
      'external_review_pending',
      'not_applicable',
    ]);
    if (typeof req.body?.status === 'string' && allowedStatuses.has(req.body.status)) {
      item.status = req.body.status as typeof item.status;
    }
    if (typeof req.body?.honestSummary === 'string') {
      item.honestSummary = req.body.honestSummary.trim().slice(0, 1000);
    }
    item.updatedAt = new Date().toISOString();
    res.json({ ok: true, requestId: req.requestId, item });
  });

  // Data Room & Governance Docs
  router.patch('/data-room/:id', (req: AuthenticatedRequest, res) => {
    const doc = part5.governanceDocuments.find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Governance doc missing.' } });
      return;
    }
    const st = req.body?.supplyStatus;
    if (st === 'Not yet supplied' || st === 'Draft prepared' || st === 'Executed & filed') {
      doc.supplyStatus = st;
    }
    if (typeof req.body?.notes === 'string') {
      doc.notes = req.body.notes.trim().slice(0, 1000);
    }
    doc.updatedAt = new Date().toISOString();
    res.json({ ok: true, requestId: req.requestId, document: doc });
  });

  // 20-section Pitch Deck
  router.patch('/pitch-deck/:id', (req: AuthenticatedRequest, res) => {
    const slide = part5.pitchDeckSections.find((s) => s.id === req.params.id);
    if (!slide) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Pitch section missing.' } });
      return;
    }
    if (typeof req.body?.headline === 'string') slide.headline = req.body.headline.slice(0, 300);
    if (typeof req.body?.bodyNotes === 'string') slide.bodyNotes = req.body.bodyNotes.slice(0, 3000);
    if (typeof req.body?.evidenceTag === 'string') slide.evidenceTag = req.body.evidenceTag.slice(0, 80);
    res.json({ ok: true, requestId: req.requestId, slide });
  });

  // Evidence Claims Registry
  router.post('/evidence-claims', (req: AuthenticatedRequest, res) => {
    const claimText = typeof req.body?.claimText === 'string' ? req.body.claimText.trim() : '';
    if (claimText.length < 5) {
      res.status(400).json({ ok: false, error: { code: 'validation_error', message: 'Claim text too short.' } });
      return;
    }
    const claim = {
      id: `evc-${crypto.randomBytes(3).toString('hex')}`,
      claimText,
      category: (req.body?.category || 'Product') as Part5ClaimCategory,
      classification: (req.body?.classification || 'Planning Assumption') as Part5ClaimClass,
      confidence: (req.body?.confidence || 'Medium') as 'High' | 'Medium' | 'Low',
      sourceRef: String(req.body?.sourceRef || 'Founder Entry').slice(0, 200),
      approvedForExternal: Boolean(req.body?.approvedForExternal),
    };
    part5.evidenceClaims.unshift(claim);
    res.status(201).json({ ok: true, requestId: req.requestId, claim });
  });

  // Investor CRM
  router.post('/investors', (req: AuthenticatedRequest, res) => {
    const fundName = typeof req.body?.fundName === 'string' ? req.body.fundName.trim() : '';
    if (fundName.length < 2) {
      res.status(400).json({ ok: false, error: { code: 'validation_error', message: 'Fund or investor name required.' } });
      return;
    }
    const investor = {
      id: `inv-${crypto.randomBytes(4).toString('hex')}`,
      fundName,
      partnerName: String(req.body?.partnerName || '').trim(),
      website: String(req.body?.website || '').trim(),
      thesis: String(req.body?.thesis || '').trim(),
      stage: 'researching' as const,
      followUpDate: String(req.body?.followUpDate || '').trim(),
      nextAction: String(req.body?.nextAction || '').trim(),
      notes: String(req.body?.notes || '').trim(),
      createdAt: new Date().toISOString(),
    };
    part5.investors.unshift(investor);
    res.status(201).json({ ok: true, requestId: req.requestId, investor });
  });

  router.patch('/investors/:id', (req: AuthenticatedRequest, res) => {
    const inv = part5.investors.find((i) => i.id === req.params.id);
    if (!inv) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Investor record not found.' } });
      return;
    }
    const validStages = new Set(['researching', 'intro_requested', 'first_meeting', 'diligence', 'passed', 'committed']);
    if (typeof req.body?.stage === 'string' && validStages.has(req.body.stage)) {
      inv.stage = req.body.stage as typeof inv.stage;
    }
    res.json({ ok: true, requestId: req.requestId, investor: inv });
  });

  return router;
}

type Part5ClaimCategory = 'Product' | 'Architecture' | 'Commercial' | 'Market' | 'Financial';
type Part5ClaimClass =
  | 'Verified Fact'
  | 'Modeled Estimate'
  | 'Planning Assumption'
  | 'Roadmap Item'
  | 'Unknown / Pending';
