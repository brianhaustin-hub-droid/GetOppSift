import crypto from 'node:crypto';
import type {
  CommercialQuotation,
  CrmContact,
  CrmFollowUp,
  CrmOpportunity,
  CrmOrganization,
  CustomerInterviewRecord,
  EnterpriseReadinessItem,
  FinancialScenario,
  GovernanceDocumentItem,
  InvestorEvidenceClaim,
  InvestorPipelineRecord,
  ManagedPilotRecord,
  Part5CommercialWorkspace,
  PitchDeckSection,
  ValidationEvidenceItem,
} from '../../src/types/part5Commercial';
import { CRM_PIPELINE_STAGES, MANAGED_PILOT_STAGES, VALIDATION_EVIDENCE_STAGES } from '../../src/types/part5Commercial';
import { createInitialPart5Workspace, createSampleDeliverables, createSyntheticDemoPilot } from './part5CommercialStore';
import { adminClient, writeAudit } from './supabasePlatformRepository';

type Row = Record<string, any>;

function iso(value: unknown): string {
  return value ? new Date(String(value)).toISOString() : new Date().toISOString();
}

function fail(message: string, status = 400, code = 'validation_error') {
  return Object.assign(new Error(message), { status, code });
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function str(value: unknown, fallback = ''): string {
  return value === null || value === undefined ? fallback : String(value);
}

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------

export function mapPilot(row: Row): ManagedPilotRecord {
  return {
    id: String(row.id),
    isSyntheticDemo: Boolean(row.is_synthetic_demo),
    bannerLabel: str(row.banner_label, row.is_synthetic_demo ? 'OPPSIFT DEMONSTRATION PROJECT — NOT A REAL CUSTOMER ENGAGEMENT' : 'INTERNAL PILOT PLANNING RECORD — PERSISTENT RECORD'),
    title: str(row.title),
    clientOrganization: str(row.client_organization),
    primaryContact: str(row.primary_contact),
    useCaseCategory: str(row.use_case_category),
    modality: str(row.modality, 'Text / Reasoning') as ManagedPilotRecord['modality'],
    domainExpertise: Array.isArray(row.domain_expertise) ? row.domain_expertise.map(String) : [],
    targetTaskCount: num(row.target_task_count),
    completedTaskCount: num(row.completed_task_count),
    qaMode: str(row.qa_mode, 'single_review') as ManagedPilotRecord['qaMode'],
    samplingRatePct: num(row.sampling_rate_pct, 100),
    reviewerAgreementPct: row.reviewer_agreement_pct === null || row.reviewer_agreement_pct === undefined ? null : num(row.reviewer_agreement_pct),
    revisionCount: num(row.revision_count),
    pricingModel: str(row.pricing_model, 'fixed_pilot') as ManagedPilotRecord['pricingModel'],
    estimatedValueUsd: num(row.estimated_value_usd),
    directCostBudgetUsd: num(row.direct_cost_budget_usd),
    stageIndex: num(row.stage_index),
    stageNotes: str(row.stage_notes),
    deliverableFormat: str(row.deliverable_format, 'JSONL + QA Summary') as ManagedPilotRecord['deliverableFormat'],
    closeoutSummary: str(row.closeout_summary),
    linkedDeliverableSlugs: Array.isArray(row.linked_deliverable_slugs) ? row.linked_deliverable_slugs.map(String) : [],
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapInterview(row: Row): CustomerInterviewRecord {
  const answers = row.answers && typeof row.answers === 'object' ? row.answers : {};
  return {
    id: String(row.id),
    segmentId: str(row.segment_id),
    organizationType: str(row.organization_type),
    respondentRole: str(row.respondent_role),
    region: str(row.region),
    researchStatus: str(row.research_status, 'planned') as CustomerInterviewRecord['researchStatus'],
    consentRecorded: Boolean(row.consent_recorded),
    interviewDate: str(row.interview_date),
    problemSeverity: str(row.problem_severity, 'moderate') as CustomerInterviewRecord['problemSeverity'],
    willingnessToEvaluatePilot: str(row.willingness_to_evaluate_pilot, 'undetermined') as CustomerInterviewRecord['willingnessToEvaluatePilot'],
    answers: {
      currentWorkflow: str(answers.currentWorkflow),
      qaBottlenecks: str(answers.qaBottlenecks),
      vendorFrustrations: str(answers.vendorFrustrations),
      domainExpertiseNeeds: str(answers.domainExpertiseNeeds),
      securityRequirements: str(answers.securityRequirements),
      pricingSensitivity: str(answers.pricingSensitivity),
    },
    keyInsights: str(row.key_insights),
    createdAt: iso(row.created_at),
  };
}

function mapEvidence(row: Row): ValidationEvidenceItem {
  return {
    id: String(row.id),
    hypothesis: str(row.hypothesis),
    segmentName: str(row.segment_name),
    stageIndex: num(row.stage_index),
    supportingNote: str(row.supporting_note),
    evidenceRef: str(row.evidence_ref),
    updatedAt: iso(row.updated_at),
  };
}

function mapCrmOrg(row: Row): CrmOrganization {
  return {
    id: String(row.id),
    name: str(row.name),
    segment: str(row.segment),
    country: str(row.country),
    website: str(row.website),
    aiFocus: str(row.ai_focus),
    notes: str(row.notes),
    createdAt: iso(row.created_at),
  };
}

function mapCrmContact(row: Row): CrmContact {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    fullName: str(row.full_name),
    roleTitle: str(row.role_title),
    email: str(row.email),
    channel: str(row.channel),
    createdAt: iso(row.created_at),
  };
}

function mapCrmOpp(row: Row): CrmOpportunity {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    title: str(row.title),
    stageIndex: num(row.stage_index),
    outcome: str(row.outcome, 'open') as CrmOpportunity['outcome'],
    estimatedValueUsd: num(row.estimated_value_usd),
    probabilityPct: num(row.probability_pct, 10),
    nextAction: str(row.next_action),
    owner: str(row.owner),
    updatedAt: iso(row.updated_at),
  };
}

function mapCrmFollowUp(row: Row): CrmFollowUp {
  return {
    id: String(row.id),
    opportunityId: String(row.opportunity_id),
    dueDate: str(row.due_date),
    taskSummary: str(row.task_summary),
    completed: Boolean(row.completed),
  };
}

export function computeQuotationFinancials(input: {
  pricingModel: string;
  taskVolume: number;
  estimatedMinutesPerTask: number;
  billableRatePerUnit: number;
  setupFee: number;
  contributorRatePerHour: number;
  qaOverheadPct: number;
  kycUnitsCount: number;
  kycUnitCost: number;
  paymentFeePct: number;
  infraAndToolingFlat: number;
  targetGrossMarginFloorPct: number;
}) {
  const nonNeg = (v: number) => (Number.isFinite(v) && v >= 0 ? v : 0);
  const tasks = nonNeg(input.taskVolume);
  const mins = nonNeg(input.estimatedMinutesPerTask);
  const totalEstimatedHours = Number(((tasks * mins) / 60).toFixed(4));
  const grossDeliverySubtotal =
    input.pricingModel === 'per_task'
      ? tasks * nonNeg(input.billableRatePerUnit)
      : input.pricingModel === 'hourly'
        ? totalEstimatedHours * nonNeg(input.billableRatePerUnit)
        : nonNeg(input.billableRatePerUnit);
  const setupFee = nonNeg(input.setupFee);
  const totalQuotedPrice = Number((grossDeliverySubtotal + setupFee).toFixed(2));
  const contributorDirectCost = Number((totalEstimatedHours * nonNeg(input.contributorRatePerHour)).toFixed(2));
  const qaOverheadCost = Number((contributorDirectCost * (Math.min(100, nonNeg(input.qaOverheadPct)) / 100)).toFixed(2));
  const kycCost = Number((nonNeg(input.kycUnitsCount) * nonNeg(input.kycUnitCost)).toFixed(2));
  const paymentProcessingCost = Number((totalQuotedPrice * (Math.min(100, nonNeg(input.paymentFeePct)) / 100)).toFixed(2));
  const infraAndToolingFlat = nonNeg(input.infraAndToolingFlat);
  const totalEstimatedDirectCost = Number(
    (contributorDirectCost + qaOverheadCost + kycCost + paymentProcessingCost + infraAndToolingFlat).toFixed(2),
  );
  const estimatedGrossProfit = Number((totalQuotedPrice - totalEstimatedDirectCost).toFixed(2));
  const estimatedGrossMarginPct = totalQuotedPrice > 0 ? Number(((estimatedGrossProfit / totalQuotedPrice) * 100).toFixed(2)) : 0;
  const effectiveUnitPrice = tasks > 0 ? Number((totalQuotedPrice / tasks).toFixed(2)) : totalQuotedPrice;
  return {
    pricingAssumptions: {
      pricingModel: input.pricingModel,
      taskVolume: tasks,
      estimatedMinutesPerTask: mins,
      billableRatePerUnit: nonNeg(input.billableRatePerUnit),
      setupFee,
      currency: 'quoted',
    },
    costBreakdown: {
      totalEstimatedHours,
      contributorDirectCost,
      qaOverheadCost,
      kycCost,
      paymentProcessingCost,
      infraAndToolingFlat,
      totalEstimatedDirectCost,
    },
    marginSummary: {
      grossDeliverySubtotal: Number(grossDeliverySubtotal.toFixed(2)),
      totalQuotedPrice,
      estimatedGrossProfit,
      estimatedGrossMarginPct,
      effectiveUnitPrice,
      meetsTargetMarginFloor:
        totalQuotedPrice > 0 && estimatedGrossMarginPct >= nonNeg(input.targetGrossMarginFloorPct),
    },
  };
}

export function mapQuotation(row: Row): CommercialQuotation & {
  version: number;
  pricingAssumptions: Record<string, unknown>;
  costBreakdown: Record<string, unknown>;
  marginSummary: Record<string, unknown>;
  approvedAt: string | null;
} {
  const checklist = row.legal_checklist && typeof row.legal_checklist === 'object' ? row.legal_checklist : {};
  return {
    id: String(row.id),
    quotationCode: str(row.quotation_code),
    status: str(row.status, 'draft_quotation') as CommercialQuotation['status'],
    disclaimer: str(row.disclaimer, 'DRAFT QUOTATION / PROPOSAL PREVIEW — NOT A SIGNED CONTRACT OR TAX INVOICE') as CommercialQuotation['disclaimer'],
    clientOrganization: str(row.client_organization),
    useCaseTitle: str(row.use_case_title),
    currency: str(row.currency, 'USD') as CommercialQuotation['currency'],
    pricingModel: str(row.pricing_model, 'per_task') as CommercialQuotation['pricingModel'],
    taskVolume: num(row.task_volume),
    estimatedMinutesPerTask: num(row.estimated_minutes_per_task),
    billableRatePerUnit: num(row.billable_rate_per_unit),
    setupFee: num(row.setup_fee),
    contributorRatePerHour: num(row.contributor_rate_per_hour),
    qaOverheadPct: num(row.qa_overhead_pct),
    kycUnitsCount: num(row.kyc_units_count),
    kycUnitCost: num(row.kyc_unit_cost),
    paymentFeePct: num(row.payment_fee_pct),
    infraAndToolingFlat: num(row.infra_and_tooling_flat),
    targetGrossMarginFloorPct: num(row.target_gross_margin_floor_pct, 35),
    timelineWeeks: num(row.timeline_weeks, 4),
    deliverableFormat: str(row.deliverable_format),
    legalChecklist: {
      msaReviewed: Boolean(checklist.msaReviewed),
      dpaReviewed: Boolean(checklist.dpaReviewed),
      ipClauseConfirmed: Boolean(checklist.ipClauseConfirmed),
      paymentTermsConfirmed: Boolean(checklist.paymentTermsConfirmed),
    },
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    version: num(row.version, 1),
    pricingAssumptions: row.pricing_assumptions && typeof row.pricing_assumptions === 'object' ? row.pricing_assumptions : {},
    costBreakdown: row.cost_breakdown && typeof row.cost_breakdown === 'object' ? row.cost_breakdown : {},
    marginSummary: row.margin_summary && typeof row.margin_summary === 'object' ? row.margin_summary : {},
    approvedAt: row.approved_at ? iso(row.approved_at) : null,
  };
}

export function mapScenario(row: Row): FinancialScenario & { isHypothetical: boolean; scenarioType: string } {
  const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
  return {
    id: str(row.id) as FinancialScenario['id'],
    name: str(row.name),
    description: str(row.description),
    currency: str(row.currency, 'USD') as FinancialScenario['currency'],
    fxToUsdRate: num(payload.fxToUsdRate, 1) || 1,
    revenue: payload.revenue || {},
    directCosts: payload.directCosts || {},
    opex: payload.opex || {},
    useOfFunds: payload.useOfFunds || {},
    updatedAt: iso(row.updated_at),
    isHypothetical: Boolean(row.is_hypothetical ?? true),
    scenarioType: str(row.scenario_type, 'planning_projection'),
  };
}

function mapReadiness(row: Row): EnterpriseReadinessItem {
  return {
    id: String(row.id),
    topicNumber: num(row.topic_number),
    category: str(row.category, 'Security') as EnterpriseReadinessItem['category'],
    topic: str(row.topic),
    claimLayer: str(row.claim_layer, 'Policy') as EnterpriseReadinessItem['claimLayer'],
    status: str(row.status, 'not_started') as EnterpriseReadinessItem['status'],
    owner: str(row.owner),
    honestSummary: str(row.honest_summary),
    artifactLink: str(row.artifact_link),
    updatedAt: iso(row.updated_at),
  };
}

function mapDoc(row: Row): GovernanceDocumentItem {
  return {
    id: String(row.id),
    folderCode: str(row.folder_code),
    title: str(row.title),
    category: str(row.category, 'Corporate Formation') as GovernanceDocumentItem['category'],
    supplyStatus: str(row.supply_status, 'Not yet supplied') as GovernanceDocumentItem['supplyStatus'],
    owner: str(row.owner),
    notes: str(row.notes),
    updatedAt: iso(row.updated_at),
  };
}

function mapSlide(row: Row): PitchDeckSection {
  return {
    id: String(row.id),
    order: num(row.display_order),
    title: str(row.title),
    headline: str(row.headline),
    bodyNotes: str(row.body_notes),
    evidenceTag: str(row.evidence_tag),
  };
}

function mapClaim(row: Row): InvestorEvidenceClaim {
  return {
    id: String(row.id),
    claimText: str(row.claim_text),
    category: str(row.category, 'Product') as InvestorEvidenceClaim['category'],
    classification: str(row.classification, 'Planning Assumption') as InvestorEvidenceClaim['classification'],
    confidence: str(row.confidence, 'Medium') as InvestorEvidenceClaim['confidence'],
    sourceRef: str(row.source_ref),
    approvedForExternal: Boolean(row.approved_for_external),
  };
}

function mapInvestor(row: Row): InvestorPipelineRecord {
  return {
    id: String(row.id),
    fundName: str(row.fund_name),
    partnerName: str(row.partner_name),
    website: str(row.website),
    thesis: str(row.thesis),
    stage: str(row.stage, 'researching') as InvestorPipelineRecord['stage'],
    followUpDate: str(row.follow_up_date),
    nextAction: str(row.next_action),
    notes: str(row.notes),
    createdAt: iso(row.created_at),
  };
}

export function mapDemoDeliverable(row: Row) {
  return {
    id: String(row.id),
    slug: str(row.slug),
    category: str(row.category) as any,
    title: str(row.title),
    subtitle: str(row.subtitle),
    watermark: str(row.watermark, 'OPPSIFT DEMONSTRATION MATERIAL — SYNTHETIC DATA') as any,
    format: str(row.format, 'JSON') as any,
    recordCountLabel: str(row.record_count_label),
    summary: str(row.summary),
    schemaFields: Array.isArray(row.schema_fields) ? row.schema_fields.map(String) : [],
    samplePayload: str(row.sample_payload),
  };
}

// ---------------------------------------------------------------------------
// Workspace bootstrap and retrieval
// ---------------------------------------------------------------------------

async function ensureWorkspaceSeed(): Promise<void> {
  const admin = adminClient();
  const defaults = createInitialPart5Workspace();

  const { data: demoPilot } = await admin.from('managed_pilots').select('id').eq('is_synthetic_demo', true).limit(1);
  if (!demoPilot || demoPilot.length === 0) {
    const sample = createSyntheticDemoPilot();
    await admin.from('managed_pilots').insert({
      is_synthetic_demo: true,
      banner_label: sample.bannerLabel,
      title: sample.title,
      client_organization: sample.clientOrganization,
      primary_contact: sample.primaryContact,
      use_case_category: sample.useCaseCategory,
      modality: sample.modality,
      domain_expertise: sample.domainExpertise,
      target_task_count: sample.targetTaskCount,
      completed_task_count: sample.completedTaskCount,
      qa_mode: sample.qaMode,
      sampling_rate_pct: sample.samplingRatePct,
      reviewer_agreement_pct: sample.reviewerAgreementPct,
      revision_count: sample.revisionCount,
      pricing_model: sample.pricingModel,
      estimated_value_usd: 0,
      direct_cost_budget_usd: 0,
      stage_index: sample.stageIndex,
      stage_notes: sample.stageNotes,
      deliverable_format: sample.deliverableFormat,
      closeout_summary: sample.closeoutSummary,
      linked_deliverable_slugs: sample.linkedDeliverableSlugs,
      objectives: 'Synthetic demonstration walkthrough only.',
      scope_summary: 'NOT A REAL CUSTOMER ENGAGEMENT — synthetic data for product demonstration.',
    });
  }

  const { data: demoDeliverables } = await admin.from('demo_sample_deliverables').select('id').limit(1);
  if (!demoDeliverables || demoDeliverables.length === 0) {
    const samples = createSampleDeliverables();
    await admin.from('demo_sample_deliverables').upsert(
      samples.map((d) => ({
        slug: d.slug,
        category: d.category,
        title: d.title,
        subtitle: d.subtitle,
        watermark: d.watermark,
        format: d.format,
        record_count_label: d.recordCountLabel,
        summary: d.summary,
        schema_fields: d.schemaFields,
        sample_payload: d.samplePayload,
        is_synthetic: true,
      })),
      { onConflict: 'slug' },
    );
  }

  for (const scenario of defaults.financialScenarios) {
    await admin
      .from('financial_scenarios')
      .upsert(
        {
          id: scenario.id,
          name: scenario.name,
          description: scenario.description,
          currency: scenario.currency,
          payload: {
            fxToUsdRate: scenario.fxToUsdRate,
            revenue: scenario.revenue,
            directCosts: scenario.directCosts,
            opex: scenario.opex,
            useOfFunds: scenario.useOfFunds,
          },
          is_hypothetical: true,
          scenario_type: 'planning_projection',
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );
  }

  const { count: readinessCount } = await admin.from('enterprise_readiness').select('id', { count: 'exact', head: true });
  if (!readinessCount) {
    await admin.from('enterprise_readiness').insert(
      defaults.enterpriseReadiness.map((item) => ({
        topic_number: item.topicNumber,
        category: item.category,
        topic: item.topic,
        claim_layer: item.claimLayer,
        status: item.status,
        owner: item.owner,
        honest_summary: item.honestSummary,
        artifact_link: item.artifactLink,
      })),
    );
  }

  const { count: docCount } = await admin.from('governance_documents').select('id', { count: 'exact', head: true });
  if (!docCount) {
    await admin.from('governance_documents').insert(
      defaults.governanceDocuments.map((doc) => ({
        folder_code: doc.folderCode,
        title: doc.title,
        category: doc.category,
        supply_status: doc.supplyStatus,
        owner: doc.owner,
        notes: doc.notes,
      })),
    );
  }

  const { count: slideCount } = await admin.from('pitch_deck_sections').select('id', { count: 'exact', head: true });
  if (!slideCount) {
    await admin.from('pitch_deck_sections').insert(
      defaults.pitchDeckSections.map((slide) => ({
        display_order: slide.order,
        title: slide.title,
        headline: slide.headline,
        body_notes: slide.bodyNotes,
        evidence_tag: slide.evidenceTag,
      })),
    );
  }

  const { count: claimCount } = await admin.from('evidence_claims').select('id', { count: 'exact', head: true });
  if (!claimCount) {
    await admin.from('evidence_claims').insert(
      defaults.evidenceClaims.map((claim) => ({
        claim_text: claim.claimText,
        category: claim.category,
        classification: claim.classification,
        confidence: claim.confidence,
        source_ref: claim.sourceRef,
        approved_for_external: claim.approvedForExternal,
      })),
    );
  }

  const { count: evidenceCount } = await admin.from('validation_evidence').select('id', { count: 'exact', head: true });
  if (!evidenceCount) {
    await admin.from('validation_evidence').insert(
      defaults.validationEvidence.map((item) => ({
        hypothesis: item.hypothesis,
        segment_name: item.segmentName,
        stage_index: item.stageIndex,
        supporting_note: item.supportingNote,
        evidence_ref: item.evidenceRef,
      })),
    );
  }
}

export async function getPart5Workspace(): Promise<Part5CommercialWorkspace> {
  await ensureWorkspaceSeed();
  const admin = adminClient();
  const [
    pilots, interviews, evidence, crmOrgs, crmContacts, crmOpps, followUps,
    quotations, scenarios, readiness, docs, slides, claims, investors, demoDeliverables,
  ] = await Promise.all([
    admin.from('managed_pilots').select('*').order('is_synthetic_demo', { ascending: false }).order('created_at', { ascending: false }),
    admin.from('customer_interviews').select('*').order('created_at', { ascending: false }),
    admin.from('validation_evidence').select('*').order('updated_at', { ascending: false }),
    admin.from('crm_organizations').select('*').order('created_at', { ascending: false }),
    admin.from('crm_contacts').select('*').order('created_at', { ascending: false }),
    admin.from('crm_opportunities').select('*').order('created_at', { ascending: false }),
    admin.from('crm_follow_ups').select('*').order('created_at', { ascending: false }),
    admin.from('commercial_quotations').select('*').order('created_at', { ascending: false }),
    admin.from('financial_scenarios').select('*').order('id'),
    admin.from('enterprise_readiness').select('*').order('topic_number'),
    admin.from('governance_documents').select('*').order('folder_code'),
    admin.from('pitch_deck_sections').select('*').order('display_order'),
    admin.from('evidence_claims').select('*').order('created_at', { ascending: false }),
    admin.from('investor_pipeline').select('*').order('created_at', { ascending: false }),
    admin.from('demo_sample_deliverables').select('*').order('title'),
  ]);
  const defaults = createInitialPart5Workspace();

  return {
    managedPilots: ((pilots.data || []) as Row[]).map(mapPilot),
    sampleDeliverables: ((demoDeliverables.data || []) as Row[]).map(mapDemoDeliverable),
    customerSegments: defaults.customerSegments,
    interviews: ((interviews.data || []) as Row[]).map(mapInterview),
    validationEvidence: ((evidence.data || []) as Row[]).map(mapEvidence),
    crmOrganizations: ((crmOrgs.data || []) as Row[]).map(mapCrmOrg),
    crmContacts: ((crmContacts.data || []) as Row[]).map(mapCrmContact),
    crmOpportunities: ((crmOpps.data || []) as Row[]).map(mapCrmOpp),
    crmFollowUps: ((followUps.data || []) as Row[]).map(mapCrmFollowUp),
    commercialServices: defaults.commercialServices,
    quotations: ((quotations.data || []) as Row[]).map(mapQuotation),
    financialScenarios: ((scenarios.data || []) as Row[]).map(mapScenario),
    enterpriseReadiness: ((readiness.data || []) as Row[]).map(mapReadiness),
    governanceDocuments: ((docs.data || []) as Row[]).map(mapDoc),
    pitchDeckSections: ((slides.data || []) as Row[]).map(mapSlide),
    evidenceClaims: ((claims.data || []) as Row[]).map(mapClaim),
    investors: ((investors.data || []) as Row[]).map(mapInvestor),
    traction: defaults.traction,
    unconfiguredProviders: defaults.unconfiguredProviders,
  };
}

export async function getPublicDemonstrations() {
  const admin = adminClient();
  const { data: pilots } = await admin.from('managed_pilots').select('*').eq('is_synthetic_demo', true).order('created_at', { ascending: false }).limit(1);
  if (!pilots || pilots.length === 0) return null;
  const { data: deliverables } = await admin.from('demo_sample_deliverables').select('*').order('title');
  return {
    syntheticPilot: mapPilot(pilots[0] as Row),
    deliverables: ((deliverables || []) as Row[]).map(mapDemoDeliverable),
  };
}

// ---------------------------------------------------------------------------
// CRM and discovery
// ---------------------------------------------------------------------------

export async function createCrmOrganization(uid: string, input: Record<string, unknown>): Promise<CrmOrganization> {
  const { data, error } = await adminClient()
    .from('crm_organizations')
    .insert({
      name: input.name,
      segment: input.segment,
      country: input.country,
      website: input.website || '',
      ai_focus: input.aiFocus,
      notes: input.notes || '',
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'crm_organization_created', targetType: 'crm_organization', targetId: String(data.id), summary: `Created CRM organization "${input.name}"` });
  return mapCrmOrg(data);
}

export async function createCrmContact(uid: string, input: Record<string, unknown>): Promise<CrmContact> {
  const admin = adminClient();
  const { data: org } = await admin.from('crm_organizations').select('id').eq('id', String(input.organizationId)).maybeSingle();
  if (!org) throw fail('Select an existing CRM organization.', 404, 'org_not_found');
  const { data, error } = await admin
    .from('crm_contacts')
    .insert({
      organization_id: input.organizationId,
      full_name: input.fullName,
      role_title: input.roleTitle || '',
      email: input.email || '',
      channel: input.channel || '',
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'crm_contact_created', targetType: 'crm_contact', targetId: String(data.id), summary: `Added contact "${input.fullName}" to CRM organization` });
  return mapCrmContact(data);
}

export async function createCrmNote(uid: string, input: Record<string, unknown>) {
  const admin = adminClient();
  if (input.organizationId) {
    const { data: org } = await admin.from('crm_organizations').select('id').eq('id', String(input.organizationId)).maybeSingle();
    if (!org) throw fail('CRM organization not found.', 404, 'org_not_found');
  }
  if (input.opportunityId) {
    const { data: opp } = await admin.from('crm_opportunities').select('id').eq('id', String(input.opportunityId)).maybeSingle();
    if (!opp) throw fail('CRM opportunity not found.', 404, 'not_found');
  }
  const { data, error } = await admin
    .from('crm_notes')
    .insert({
      organization_id: input.organizationId || null,
      opportunity_id: input.opportunityId || null,
      note_type: input.noteType || 'internal_note',
      note_text: input.noteText,
      created_by: uid,
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'crm_note_created', targetType: 'crm_note', targetId: String(data.id), summary: `Recorded ${input.noteType || 'internal_note'} on CRM record` });
  return mapCrmNote(data);
}

export function mapCrmNote(row: Row) {
  return {
    id: String(row.id),
    organizationId: row.organization_id ? String(row.organization_id) : null,
    opportunityId: row.opportunity_id ? String(row.opportunity_id) : null,
    noteType: str(row.note_type, 'internal_note'),
    noteText: str(row.note_text),
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: iso(row.created_at),
  };
}

export async function listCrmNotes(filters: { organizationId?: string; opportunityId?: string }) {
  let query = adminClient().from('crm_notes').select('*').order('created_at', { ascending: false }).limit(200);
  if (filters.organizationId) query = query.eq('organization_id', filters.organizationId);
  if (filters.opportunityId) query = query.eq('opportunity_id', filters.opportunityId);
  const { data, error } = await query;
  if (error) throw error;
  return ((data || []) as Row[]).map(mapCrmNote);
}

export async function createCrmOpportunity(uid: string, input: Record<string, unknown>): Promise<CrmOpportunity> {
  const admin = adminClient();
  const { data: org } = await admin.from('crm_organizations').select('id').eq('id', String(input.organizationId)).maybeSingle();
  if (!org) throw fail('Select an existing CRM organization.', 404, 'org_not_found');
  const stageIndex = Number(input.stageIndex) || 0;
  if (stageIndex < 0 || stageIndex >= CRM_PIPELINE_STAGES.length) throw fail('Stage index out of range.');
  const { data, error } = await admin
    .from('crm_opportunities')
    .insert({
      organization_id: input.organizationId,
      title: input.title,
      stage_index: stageIndex,
      outcome: 'open',
      estimated_value_usd: Number(input.estimatedValueUsd) || 0,
      probability_pct: Number(input.probabilityPct ?? 10),
      next_action: input.nextAction,
      owner: input.owner || 'Founder',
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'crm_opportunity_created', targetType: 'crm_opportunity', targetId: String(data.id), summary: `Created CRM opportunity "${input.title}"` });
  return mapCrmOpp(data);
}

export async function updateCrmOpportunity(uid: string, id: string, patch: Record<string, unknown>): Promise<CrmOpportunity> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('crm_opportunities').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Opportunity not found.', 404, 'not_found');
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.stageIndex !== undefined) {
    const stageIndex = Number(patch.stageIndex);
    if (!Number.isInteger(stageIndex) || stageIndex < 0 || stageIndex >= CRM_PIPELINE_STAGES.length) {
      throw fail(`Stage index must be between 0 and ${CRM_PIPELINE_STAGES.length - 1}.`, 400, 'invalid_stage');
    }
    update.stage_index = stageIndex;
  }
  if (patch.outcome !== undefined) {
    if (!['open', 'won', 'closed_lost'].includes(String(patch.outcome))) throw fail('Invalid outcome.', 400, 'invalid_outcome');
    update.outcome = patch.outcome;
  }
  if (typeof patch.nextAction === 'string' && patch.nextAction.trim()) update.next_action = patch.nextAction.trim().slice(0, 300);
  if (typeof patch.title === 'string' && patch.title.trim().length >= 3) update.title = patch.title.trim();
  if (patch.probabilityPct !== undefined) update.probability_pct = Number(patch.probabilityPct);
  if (patch.estimatedValueUsd !== undefined) update.estimated_value_usd = Number(patch.estimatedValueUsd);
  const { data, error: ue } = await admin.from('crm_opportunities').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'crm_opportunity_updated', targetType: 'crm_opportunity', targetId: id, summary: `Updated CRM opportunity "${data.title}"` });
  return mapCrmOpp(data);
}

export async function createCrmFollowUp(uid: string, input: Record<string, unknown>): Promise<CrmFollowUp> {
  const admin = adminClient();
  const { data: opp } = await admin.from('crm_opportunities').select('id').eq('id', String(input.opportunityId)).maybeSingle();
  if (!opp) throw fail('Opportunity not found.', 404, 'not_found');
  const { data, error } = await admin
    .from('crm_follow_ups')
    .insert({
      opportunity_id: input.opportunityId,
      due_date: input.dueDate || 'TBD',
      task_summary: input.taskSummary,
      completed: false,
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'crm_followup_created', targetType: 'crm_follow_up', targetId: String(data.id), summary: `Logged follow-up "${input.taskSummary}"` });
  return mapCrmFollowUp(data);
}

export async function updateCrmFollowUp(uid: string, id: string, patch: Record<string, unknown>): Promise<CrmFollowUp> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('crm_follow_ups').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Follow-up not found.', 404, 'not_found');
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.completed !== undefined) update.completed = Boolean(patch.completed);
  if (typeof patch.taskSummary === 'string' && patch.taskSummary.trim().length >= 3) update.task_summary = patch.taskSummary.trim();
  if (typeof patch.dueDate === 'string') update.due_date = patch.dueDate.trim() || 'TBD';
  const { data, error: ue } = await admin.from('crm_follow_ups').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'crm_followup_updated', targetType: 'crm_follow_up', targetId: id, summary: `Updated follow-up "${data.task_summary}"` });
  return mapCrmFollowUp(data);
}

export async function createInterview(uid: string, input: Record<string, unknown>): Promise<CustomerInterviewRecord> {
  const { data, error } = await adminClient()
    .from('customer_interviews')
    .insert({
      segment_id: input.segmentId,
      organization_type: input.organizationType,
      respondent_role: input.respondentRole,
      region: input.region,
      research_status: input.researchStatus,
      consent_recorded: Boolean(input.consentRecorded),
      interview_date: input.interviewDate || '',
      problem_severity: input.problemSeverity,
      willingness_to_evaluate_pilot: input.willingnessToEvaluatePilot,
      answers: input.answers || {},
      key_insights: input.keyInsights || '',
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'discovery_interview_logged', targetType: 'customer_interview', targetId: String(data.id), summary: `Logged customer discovery interview (${input.researchStatus})` });
  return mapInterview(data);
}

export async function createEvidence(uid: string, input: Record<string, unknown>): Promise<ValidationEvidenceItem> {
  const stageIndex = Number(input.stageIndex);
  if (!Number.isInteger(stageIndex) || stageIndex < 0 || stageIndex >= VALIDATION_EVIDENCE_STAGES.length) throw fail('Stage index out of range.');
  const { data, error } = await adminClient()
    .from('validation_evidence')
    .insert({
      hypothesis: input.hypothesis || 'Commercial validation milestone',
      segment_name: input.segmentName || 'Enterprise AI Product Teams',
      stage_index: stageIndex,
      supporting_note: input.supportingNote,
      evidence_ref: input.evidenceRef,
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'discovery_evidence_logged', targetType: 'validation_evidence', targetId: String(data.id), summary: `Logged validation evidence at stage ${stageIndex}` });
  return mapEvidence(data);
}

export async function updateEvidence(uid: string, id: string, input: Record<string, unknown>): Promise<ValidationEvidenceItem> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('validation_evidence').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Evidence item missing.', 404, 'not_found');
  const stageIndex = Number(input.stageIndex);
  if (!Number.isInteger(stageIndex) || stageIndex < 0 || stageIndex >= VALIDATION_EVIDENCE_STAGES.length) throw fail('Stage index out of range.');
  const { data, error: ue } = await admin
    .from('validation_evidence')
    .update({
      stage_index: stageIndex,
      supporting_note: input.supportingNote,
      evidence_ref: input.evidenceRef,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'discovery_evidence_updated', targetType: 'validation_evidence', targetId: id, summary: `Advanced validation evidence to stage ${stageIndex}` });
  return mapEvidence(data);
}

// ---------------------------------------------------------------------------
// Managed pilots
// ---------------------------------------------------------------------------

export async function createPilot(uid: string, input: Record<string, unknown>): Promise<ManagedPilotRecord & { objectives: string; scopeSummary: string }> {
  const { data, error } = await adminClient()
    .from('managed_pilots')
    .insert({
      is_synthetic_demo: false,
      banner_label: 'INTERNAL PILOT PLANNING RECORD — PERSISTENT RECORD',
      title: input.title,
      client_organization: input.clientOrganization,
      primary_contact: input.primaryContact || '',
      use_case_category: input.useCaseCategory,
      modality: input.modality,
      domain_expertise: input.domainExpertise || ['General AI Evaluation'],
      target_task_count: input.targetTaskCount,
      completed_task_count: 0,
      qa_mode: input.qaMode,
      sampling_rate_pct: input.samplingRatePct,
      reviewer_agreement_pct: null,
      revision_count: 0,
      pricing_model: input.pricingModel,
      estimated_value_usd: input.estimatedValueUsd,
      direct_cost_budget_usd: input.directCostBudgetUsd,
      stage_index: 0,
      stage_notes: input.stageNotes || '',
      deliverable_format: input.deliverableFormat,
      closeout_summary: '',
      linked_deliverable_slugs: [],
      objectives: input.objectives || '',
      scope_summary: input.scopeSummary || '',
      customer_organization_id: input.customerOrganizationId || null,
      created_by: uid,
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'managed_pilot_created', targetType: 'managed_pilot', targetId: String(data.id), summary: `Created managed pilot plan "${input.title}"` });
  return { ...mapPilot(data), objectives: str(data.objectives), scopeSummary: str(data.scope_summary) };
}

export async function getPilotLifecycle(id: string) {
  const admin = adminClient();
  const { data: pilot, error } = await admin.from('managed_pilots').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!pilot) throw fail('Managed pilot not found.', 404, 'not_found');
  const [milestones, contributors, risks, feedback, reviews] = await Promise.all([
    admin.from('managed_pilot_milestones').select('*').eq('pilot_id', id).order('sort_order').order('created_at'),
    admin.from('managed_pilot_contributors').select('*, app_users!managed_pilot_contributors_contributor_id_fkey(display_name,email)').eq('pilot_id', id).order('created_at'),
    admin.from('managed_pilot_risks').select('*').eq('pilot_id', id).order('created_at'),
    admin.from('managed_pilot_feedback').select('*').eq('pilot_id', id).order('created_at', { ascending: false }),
    admin.from('managed_pilot_reviews').select('*').eq('pilot_id', id).order('created_at', { ascending: false }),
  ]);
  if (contributors.error) throw contributors.error;
  return {
    pilot: { ...mapPilot(pilot), objectives: str(pilot.objectives), scopeSummary: str(pilot.scope_summary), customerOrganizationId: pilot.customer_organization_id ? String(pilot.customer_organization_id) : null, approvedAt: pilot.approved_at ? iso(pilot.approved_at) : null, closedAt: pilot.closed_at ? iso(pilot.closed_at) : null },
    milestones: ((milestones.data || []) as Row[]).map((r) => ({ id: String(r.id), pilotId: String(r.pilot_id), title: str(r.title), description: str(r.description), dueDate: str(r.due_date), status: str(r.status), sortOrder: num(r.sort_order), updatedAt: iso(r.updated_at) })),
    contributors: ((contributors.data || []) as Row[]).map((r) => {
      const u = Array.isArray(r.app_users) ? r.app_users[0] : r.app_users;
      return { id: String(r.id), pilotId: String(r.pilot_id), contributorId: String(r.contributor_id), displayName: str(u?.display_name), roleLabel: str(r.role_label), status: str(r.status), updatedAt: iso(r.updated_at) };
    }),
    risks: ((risks.data || []) as Row[]).map((r) => ({ id: String(r.id), pilotId: String(r.pilot_id), title: str(r.title), description: str(r.description), severity: str(r.severity), status: str(r.status), isBlocker: Boolean(r.is_blocker), owner: str(r.owner), updatedAt: iso(r.updated_at) })),
    feedback: ((feedback.data || []) as Row[]).map((r) => ({ id: String(r.id), pilotId: String(r.pilot_id), rating: num(r.rating), feedback: str(r.feedback), submittedByLabel: str(r.submitted_by_label), sourceLabel: str(r.source_label), createdAt: iso(r.created_at) })),
    reviews: ((reviews.data || []) as Row[]).map((r) => ({ id: String(r.id), pilotId: String(r.pilot_id), action: str(r.action), notes: str(r.notes), actorId: r.actor_id ? String(r.actor_id) : null, createdAt: iso(r.created_at) })),
  };
}

export async function updatePilot(uid: string, id: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('managed_pilots').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Managed pilot not found.', 404, 'not_found');
  if (existing.closed_at) throw fail('Closed pilots cannot be edited.', 409, 'invalid_transition');
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.stageIndex !== undefined) {
    const next = Number(patch.stageIndex);
    const current = Number(existing.stage_index);
    if (!Number.isInteger(next) || next < 0 || next >= MANAGED_PILOT_STAGES.length) throw fail('Stage index out of range (0-11).', 400, 'invalid_stage');
    if (next !== current && next !== current + 1) throw fail('Pilot stages must advance one step at a time.', 409, 'invalid_transition');
    update.stage_index = next;
  }
  if (typeof patch.stageNotes === 'string') update.stage_notes = patch.stageNotes.trim().slice(0, 2000);
  if (typeof patch.closeoutSummary === 'string') update.closeout_summary = patch.closeoutSummary.trim().slice(0, 2000);
  if (typeof patch.objectives === 'string') update.objectives = patch.objectives.trim().slice(0, 2000);
  if (typeof patch.scopeSummary === 'string') update.scope_summary = patch.scopeSummary.trim().slice(0, 2000);
  if (typeof patch.title === 'string' && patch.title.trim().length >= 4) update.title = patch.title.trim();
  if (typeof patch.clientOrganization === 'string' && patch.clientOrganization.trim().length >= 2) update.client_organization = patch.clientOrganization.trim();
  if (typeof patch.primaryContact === 'string') update.primary_contact = String(patch.primaryContact).trim();
  if (patch.customerOrganizationId !== undefined) {
    if (patch.customerOrganizationId) {
      const { data: org } = await admin.from('crm_organizations').select('id').eq('id', String(patch.customerOrganizationId)).maybeSingle();
      if (!org) throw fail('Customer CRM organization not found.', 404, 'org_not_found');
    }
    update.customer_organization_id = patch.customerOrganizationId || null;
  }
  const { data, error: ue } = await admin.from('managed_pilots').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'managed_pilot_updated', targetType: 'managed_pilot', targetId: id, summary: `Updated managed pilot "${data.title}"` });
  return { ...mapPilot(data), objectives: str(data.objectives), scopeSummary: str(data.scope_summary) };
}

export async function addPilotMilestone(uid: string, pilotId: string, input: Record<string, unknown>) {
  const admin = adminClient();
  const { data: pilot } = await admin.from('managed_pilots').select('id,closed_at').eq('id', pilotId).maybeSingle<Row>();
  if (!pilot) throw fail('Managed pilot not found.', 404, 'not_found');
  if (pilot.closed_at) throw fail('Closed pilots cannot be changed.', 409, 'invalid_transition');
  const { data, error } = await admin
    .from('managed_pilot_milestones')
    .insert({ pilot_id: pilotId, title: input.title, description: input.description || '', due_date: input.dueDate || '', status: 'pending', sort_order: Number(input.sortOrder) || 0, created_by: uid })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'pilot_milestone_created', targetType: 'managed_pilot_milestone', targetId: String(data.id), summary: `Added milestone "${input.title}" to pilot` });
  return { id: String(data.id), pilotId, title: str(data.title), description: str(data.description), dueDate: str(data.due_date), status: str(data.status), sortOrder: num(data.sort_order), updatedAt: iso(data.updated_at) };
}

export async function updatePilotMilestone(uid: string, pilotId: string, milestoneId: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('managed_pilot_milestones').select('*').eq('id', milestoneId).eq('pilot_id', pilotId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Milestone not found.', 404, 'not_found');
  const allowed = ['pending', 'in_progress', 'completed', 'blocked'];
  if (patch.status !== undefined && !allowed.includes(String(patch.status))) throw fail('Invalid milestone status.', 400, 'invalid_status');
  if (existing.status === 'completed' && patch.status && patch.status !== 'completed') throw fail('Completed milestones cannot be reopened.', 409, 'invalid_transition');
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) update.status = patch.status;
  if (typeof patch.title === 'string' && patch.title.trim().length >= 2) update.title = patch.title.trim();
  if (typeof patch.description === 'string') update.description = patch.description;
  if (typeof patch.dueDate === 'string') update.due_date = patch.dueDate;
  const { data, error: ue } = await admin.from('managed_pilot_milestones').update(update).eq('id', milestoneId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'pilot_milestone_updated', targetType: 'managed_pilot_milestone', targetId: milestoneId, summary: `Updated pilot milestone to ${data.status}` });
  return { id: String(data.id), pilotId, title: str(data.title), description: str(data.description), dueDate: str(data.due_date), status: str(data.status), sortOrder: num(data.sort_order), updatedAt: iso(data.updated_at) };
}

export async function assignPilotContributor(uid: string, pilotId: string, contributorId: string, roleLabel: string) {
  const admin = adminClient();
  const { data: pilot } = await admin.from('managed_pilots').select('id,closed_at').eq('id', pilotId).maybeSingle<Row>();
  if (!pilot) throw fail('Managed pilot not found.', 404, 'not_found');
  if (pilot.closed_at) throw fail('Closed pilots cannot be changed.', 409, 'invalid_transition');
  const { data: user } = await admin.from('app_users').select('id,account_type,display_name,email').eq('id', contributorId).maybeSingle<Row>();
  if (!user || user.account_type !== 'contributor') throw fail('Contributor account not found.', 404, 'contributor_not_found');
  const { data, error } = await admin
    .from('managed_pilot_contributors')
    .upsert({ pilot_id: pilotId, contributor_id: contributorId, role_label: roleLabel || 'Contributor', status: 'assigned', assigned_by: uid }, { onConflict: 'pilot_id,contributor_id' })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'pilot_contributor_assigned', targetType: 'managed_pilot_contributor', targetId: String(data.id), summary: `Assigned contributor ${user.display_name} to pilot` });
  return { id: String(data.id), pilotId, contributorId, displayName: str(user.display_name), roleLabel: str(data.role_label), status: str(data.status), updatedAt: iso(data.updated_at) };
}

export async function removePilotContributor(uid: string, pilotId: string, contributorId: string) {
  const admin = adminClient();
  const { data, error } = await admin
    .from('managed_pilot_contributors')
    .update({ status: 'removed', updated_at: new Date().toISOString() })
    .eq('pilot_id', pilotId)
    .eq('contributor_id', contributorId)
    .select('*')
    .maybeSingle<Row>();
  if (error) throw error;
  if (!data) throw fail('Pilot assignment not found.', 404, 'not_found');
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'pilot_contributor_removed', targetType: 'managed_pilot_contributor', targetId: String(data.id), summary: 'Removed contributor from pilot assignment' });
  return { id: String(data.id), pilotId, contributorId, status: 'removed' };
}

export async function listEligiblePilotContributors() {
  const admin = adminClient();
  const { data, error } = await admin
    .from('app_users')
    .select('id,display_name,email')
    .eq('account_type', 'contributor')
    .order('display_name');
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => ({ id: String(r.id), displayName: str(r.display_name), email: str(r.email) }));
}

export async function addPilotRisk(uid: string, pilotId: string, input: Record<string, unknown>) {
  const admin = adminClient();
  const { data: pilot } = await admin.from('managed_pilots').select('id,closed_at').eq('id', pilotId).maybeSingle<Row>();
  if (!pilot) throw fail('Managed pilot not found.', 404, 'not_found');
  if (pilot.closed_at) throw fail('Closed pilots cannot be changed.', 409, 'invalid_transition');
  const { data, error } = await admin
    .from('managed_pilot_risks')
    .insert({ pilot_id: pilotId, title: input.title, description: input.description || '', severity: input.severity || 'moderate', status: 'open', is_blocker: Boolean(input.isBlocker), owner: input.owner || '', created_by: uid })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'pilot_risk_created', targetType: 'managed_pilot_risk', targetId: String(data.id), summary: `Logged pilot risk "${input.title}"` });
  return { id: String(data.id), pilotId, title: str(data.title), description: str(data.description), severity: str(data.severity), status: str(data.status), isBlocker: Boolean(data.is_blocker), owner: str(data.owner), updatedAt: iso(data.updated_at) };
}

export async function updatePilotRisk(uid: string, pilotId: string, riskId: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('managed_pilot_risks').select('*').eq('id', riskId).eq('pilot_id', pilotId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Risk not found.', 404, 'not_found');
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) {
    if (!['open', 'mitigated', 'closed'].includes(String(patch.status))) throw fail('Invalid risk status.', 400, 'invalid_status');
    if (existing.status === 'closed' && patch.status !== 'closed') throw fail('Closed risks cannot be reopened.', 409, 'invalid_transition');
    update.status = patch.status;
  }
  if (patch.severity !== undefined) {
    if (!['low', 'moderate', 'high', 'critical'].includes(String(patch.severity))) throw fail('Invalid severity.', 400, 'invalid_severity');
    update.severity = patch.severity;
  }
  if (patch.isBlocker !== undefined) update.is_blocker = Boolean(patch.isBlocker);
  if (typeof patch.owner === 'string') update.owner = patch.owner.trim();
  if (typeof patch.description === 'string') update.description = patch.description.trim();
  const { data, error: ue } = await admin.from('managed_pilot_risks').update(update).eq('id', riskId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'pilot_risk_updated', targetType: 'managed_pilot_risk', targetId: riskId, summary: `Updated pilot risk to ${data.status}` });
  return { id: String(data.id), pilotId, title: str(data.title), description: str(data.description), severity: str(data.severity), status: str(data.status), isBlocker: Boolean(data.is_blocker), owner: str(data.owner), updatedAt: iso(data.updated_at) };
}

export async function addPilotFeedback(uid: string, pilotId: string, input: Record<string, unknown>) {
  const admin = adminClient();
  const { data: pilot } = await admin.from('managed_pilots').select('id').eq('id', pilotId).maybeSingle<Row>();
  if (!pilot) throw fail('Managed pilot not found.', 404, 'not_found');
  const { data, error } = await admin
    .from('managed_pilot_feedback')
    .insert({ pilot_id: pilotId, rating: Number(input.rating), feedback: input.feedback || '', submitted_by_label: input.submittedByLabel || '', source_label: input.sourceLabel || 'manual_entry', created_by: uid })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'pilot_feedback_logged', targetType: 'managed_pilot_feedback', targetId: String(data.id), summary: `Logged managed pilot feedback (${input.rating}/5)` });
  return { id: String(data.id), pilotId, rating: num(data.rating), feedback: str(data.feedback), submittedByLabel: str(data.submitted_by_label), sourceLabel: str(data.source_label), createdAt: iso(data.created_at) };
}

export async function reviewPilot(uid: string, pilotId: string, input: { action: 'submitted' | 'approved' | 'changes_requested' | 'closed'; notes: string }) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('managed_pilots').select('*').eq('id', pilotId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Managed pilot not found.', 404, 'not_found');
  if (input.action === 'approved') {
    if (existing.created_by && String(existing.created_by) === uid) throw fail('The pilot creator cannot approve their own pilot.', 403, 'separation_of_duties');
    if (existing.approved_at) throw fail('Pilot is already approved.', 409, 'invalid_transition');
    if (Number(existing.stage_index) < 5) throw fail('Pilot approval requires stage 06 (Pilot Sign-Off) or later.', 409, 'invalid_transition');
    await admin.from('managed_pilots').update({ approved_by: uid, approved_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', pilotId);
  } else if (input.action === 'closed') {
    if (Number(existing.stage_index) < MANAGED_PILOT_STAGES.length - 1) throw fail('Pilot closure requires stage 12 (Closeout & Expansion).', 409, 'invalid_transition');
    if (!String(existing.closeout_summary || '').trim()) throw fail('Add a closeout summary before closing the pilot.', 409, 'closeout_required');
    if (existing.closed_at) throw fail('Pilot is already closed.', 409, 'invalid_transition');
    await admin.from('managed_pilots').update({ closed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', pilotId);
  }
  const { data, error: ie } = await admin.from('managed_pilot_reviews').insert({ pilot_id: pilotId, action: input.action, notes: input.notes || '', actor_id: uid }).select('*').single<Row>();
  if (ie) throw ie;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: `managed_pilot_${input.action}`, targetType: 'managed_pilot', targetId: pilotId, summary: `Managed pilot review action: ${input.action}` });
  return { id: String(data.id), pilotId, action: str(data.action), notes: str(data.notes), actorId: uid, createdAt: iso(data.created_at) };
}

// ---------------------------------------------------------------------------
// Quotations
// ---------------------------------------------------------------------------

export async function createQuotation(uid: string, input: Record<string, unknown>) {
  const admin = adminClient();
  const calc = computeQuotationFinancials({
    pricingModel: String(input.pricingModel),
    taskVolume: Number(input.taskVolume),
    estimatedMinutesPerTask: Number(input.estimatedMinutesPerTask),
    billableRatePerUnit: Number(input.billableRatePerUnit),
    setupFee: Number(input.setupFee || 0),
    contributorRatePerHour: Number(input.contributorRatePerHour),
    qaOverheadPct: Number(input.qaOverheadPct),
    kycUnitsCount: Number(input.kycUnitsCount || 0),
    kycUnitCost: Number(input.kycUnitCost ?? 2.5),
    paymentFeePct: Number(input.paymentFeePct ?? 2.9),
    infraAndToolingFlat: Number(input.infraAndToolingFlat || 0),
    targetGrossMarginFloorPct: Number(input.targetGrossMarginFloorPct ?? 35),
  });
  const code = `OPP-DRAFT-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
  const { data, error } = await admin
    .from('commercial_quotations')
    .insert({
      quotation_code: code,
      status: 'draft_quotation',
      disclaimer: 'DRAFT QUOTATION / PROPOSAL PREVIEW — NOT A SIGNED CONTRACT OR TAX INVOICE',
      client_organization: input.clientOrganization,
      use_case_title: input.useCaseTitle,
      currency: input.currency,
      pricing_model: input.pricingModel,
      task_volume: input.taskVolume,
      estimated_minutes_per_task: input.estimatedMinutesPerTask,
      billable_rate_per_unit: input.billableRatePerUnit,
      setup_fee: input.setupFee || 0,
      contributor_rate_per_hour: input.contributorRatePerHour,
      qa_overhead_pct: input.qaOverheadPct,
      kyc_units_count: input.kycUnitsCount || 0,
      kyc_unit_cost: input.kycUnitCost ?? 2.5,
      payment_fee_pct: input.paymentFeePct ?? 2.9,
      infra_and_tooling_flat: input.infraAndToolingFlat || 0,
      target_gross_margin_floor_pct: input.targetGrossMarginFloorPct ?? 35,
      timeline_weeks: input.timelineWeeks ?? 4,
      deliverable_format: input.deliverableFormat || 'JSONL + QA Summary',
      legal_checklist: { msaReviewed: false, dpaReviewed: false, ipClauseConfirmed: false, paymentTermsConfirmed: false },
      pricing_assumptions: calc.pricingAssumptions,
      cost_breakdown: calc.costBreakdown,
      margin_summary: calc.marginSummary,
      version: 1,
      created_by: uid,
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await admin.from('quotation_versions').insert({ quotation_id: data.id, version: 1, snapshot: data, created_by: uid });
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'commercial_quotation_drafted', targetType: 'quotation', targetId: String(data.id), summary: `Created draft quotation ${code} for ${input.clientOrganization}` });
  return mapQuotation(data);
}

export async function updateQuotation(uid: string, id: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('commercial_quotations').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Quotation not found.', 404, 'not_found');
  if (existing.status === 'approved' || existing.status === 'archived') throw fail('Approved or archived quotations cannot be edited.', 409, 'invalid_transition');

  const update: Row = { updated_at: new Date().toISOString() };
  const editable = ['clientOrganization', 'useCaseTitle', 'currency', 'pricingModel', 'taskVolume', 'estimatedMinutesPerTask', 'billableRatePerUnit', 'setupFee', 'contributorRatePerHour', 'qaOverheadPct', 'kycUnitsCount', 'kycUnitCost', 'paymentFeePct', 'infraAndToolingFlat', 'targetGrossMarginFloorPct', 'timelineWeeks', 'deliverableFormat'] as const;
  const cols: Record<string, string> = {
    clientOrganization: 'client_organization', useCaseTitle: 'use_case_title', currency: 'currency', pricingModel: 'pricing_model',
    taskVolume: 'task_volume', estimatedMinutesPerTask: 'estimated_minutes_per_task', billableRatePerUnit: 'billable_rate_per_unit',
    setupFee: 'setup_fee', contributorRatePerHour: 'contributor_rate_per_hour', qaOverheadPct: 'qa_overhead_pct',
    kycUnitsCount: 'kyc_units_count', kycUnitCost: 'kyc_unit_cost', paymentFeePct: 'payment_fee_pct',
    infraAndToolingFlat: 'infra_and_tooling_flat', targetGrossMarginFloorPct: 'target_gross_margin_floor_pct',
    timelineWeeks: 'timeline_weeks', deliverableFormat: 'deliverable_format',
  };
  for (const key of editable) {
    if (patch[key] !== undefined) update[cols[key]] = patch[key];
  }
  if (patch.status !== undefined) {
    const next = String(patch.status);
    if (!['draft_quotation', 'proposal_preview', 'internal_review'].includes(next)) throw fail('Only draft, proposal preview or internal review status can be set here.', 400, 'invalid_status');
    update.status = next;
  }
  if (patch.legalChecklist && typeof patch.legalChecklist === 'object') {
    const lc = patch.legalChecklist as Record<string, unknown>;
    update.legal_checklist = {
      msaReviewed: Boolean(lc.msaReviewed),
      dpaReviewed: Boolean(lc.dpaReviewed),
      ipClauseConfirmed: Boolean(lc.ipClauseConfirmed),
      paymentTermsConfirmed: Boolean(lc.paymentTermsConfirmed),
    };
  }
  const merged = { ...existing, ...update };
  const calc = computeQuotationFinancials({
    pricingModel: String(merged.pricing_model),
    taskVolume: Number(merged.task_volume),
    estimatedMinutesPerTask: Number(merged.estimated_minutes_per_task),
    billableRatePerUnit: Number(merged.billable_rate_per_unit),
    setupFee: Number(merged.setup_fee),
    contributorRatePerHour: Number(merged.contributor_rate_per_hour),
    qaOverheadPct: Number(merged.qa_overhead_pct),
    kycUnitsCount: Number(merged.kyc_units_count),
    kycUnitCost: Number(merged.kyc_unit_cost),
    paymentFeePct: Number(merged.payment_fee_pct),
    infraAndToolingFlat: Number(merged.infra_and_tooling_flat),
    targetGrossMarginFloorPct: Number(merged.target_gross_margin_floor_pct),
  });
  update.pricing_assumptions = calc.pricingAssumptions;
  update.cost_breakdown = calc.costBreakdown;
  update.margin_summary = calc.marginSummary;
  update.version = Number(existing.version || 1) + 1;
  const { data, error: ue } = await admin.from('commercial_quotations').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await admin.from('quotation_versions').insert({ quotation_id: id, version: data.version, snapshot: data, created_by: uid });
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'commercial_quotation_updated', targetType: 'quotation', targetId: id, summary: `Updated quotation ${data.quotation_code} to version ${data.version}` });
  return mapQuotation(data);
}

export async function approveQuotation(uid: string, id: string) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('commercial_quotations').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Quotation not found.', 404, 'not_found');
  if (existing.status !== 'internal_review') throw fail('Quotation must be in internal_review before approval.', 409, 'invalid_transition');
  if (existing.created_by && String(existing.created_by) === uid) throw fail('The quotation creator cannot approve their own quotation.', 403, 'separation_of_duties');
  const lc = existing.legal_checklist && typeof existing.legal_checklist === 'object' ? existing.legal_checklist : {};
  if (!lc.msaReviewed || !lc.dpaReviewed || !lc.ipClauseConfirmed || !lc.paymentTermsConfirmed) {
    throw fail('Complete the legal checklist before approval.', 409, 'legal_checklist_incomplete');
  }
  const nextVersion = Number(existing.version || 1) + 1;
  const { data, error: ue } = await admin
    .from('commercial_quotations')
    .update({ status: 'approved', version: nextVersion, approved_by: uid, approved_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single<Row>();
  if (ue) throw ue;
  const { error: ve } = await admin.from('quotation_versions').insert({ quotation_id: id, version: nextVersion, snapshot: data, created_by: uid });
  if (ve) throw ve;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'commercial_quotation_approved', targetType: 'quotation', targetId: id, summary: `Approved quotation ${data.quotation_code}` });
  return mapQuotation(data);
}

export async function listQuotationVersions(id: string) {
  const admin = adminClient();
  const { data: quote } = await admin.from('commercial_quotations').select('id').eq('id', id).maybeSingle();
  if (!quote) throw fail('Quotation not found.', 404, 'not_found');
  const { data, error } = await admin.from('quotation_versions').select('*').eq('quotation_id', id).order('version', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => ({ id: String(r.id), quotationId: String(r.quotation_id), version: num(r.version), snapshot: r.snapshot || {}, createdAt: iso(r.created_at) }));
}

// ---------------------------------------------------------------------------
// Financial scenarios, funding readiness, readiness and demo
// ---------------------------------------------------------------------------

function nonNegNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export async function upsertScenario(uid: string, scenarioId: string, body: Record<string, unknown>) {
  if (!/^[a-z0-9-]{1,60}$/.test(scenarioId)) throw fail('Invalid scenario id.', 400, 'invalid_scenario_id');
  const admin = adminClient();
  const { data: existing, error } = await admin.from('financial_scenarios').select('*').eq('id', scenarioId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing && scenarioId !== 'conservative' && scenarioId !== 'base' && scenarioId !== 'growth') {
    // Custom scenarios are allowed for hypothetical planning only.
    const created = await admin
      .from('financial_scenarios')
      .insert({ id: scenarioId, name: String(body.name || `Custom Scenario ${scenarioId}`), description: String(body.description || 'Hypothetical planning scenario.'), currency: 'USD', payload: {}, is_hypothetical: true, scenario_type: 'hypothetical_scenario', updated_by: uid })
      .select('*')
      .single<Row>();
    if (created.error) throw created.error;
    return upsertScenario(uid, scenarioId, body);
  }
  if (!existing) throw fail('Scenario not found.', 404, 'not_found');
  const existingPayload = existing.payload && typeof existing.payload === 'object' ? existing.payload : {};
  const clampSection = (current: Record<string, any>, next: unknown) => {
    const out: Record<string, number> = {};
    const source = next && typeof next === 'object' ? (next as Record<string, unknown>) : {};
    for (const [key, value] of Object.entries(current || {})) {
      out[key] = nonNegNumber(source[key], nonNegNumber(current[key], 0));
    }
    return out;
  };
  const revenue = clampSection(existingPayload.revenue || {}, body.revenue);
  const directCosts = clampSection(existingPayload.directCosts || {}, body.directCosts);
  const opex = clampSection(existingPayload.opex || {}, body.opex);
  const useOfFunds = clampSection(existingPayload.useOfFunds || {}, body.useOfFunds);
  const useOfFundsSum = Object.values(useOfFunds).reduce((sum, v) => sum + v, 0);
  if (Math.abs(useOfFundsSum - 100) > 0.01) throw fail('Use of funds percentages must sum to exactly 100.', 400, 'use_of_funds_invalid');
  if ((revenue.platformFeeTakeRatePct ?? 0) > 100 || (directCosts.contributorPayoutPct ?? 0) > 100 || (directCosts.qaReviewerCostPct ?? 0) > 100) {
    throw fail('Percentage assumptions cannot exceed 100.', 400, 'invalid_percentage');
  }
  const updatedPayload = {
    fxToUsdRate: nonNegNumber(body.fxToUsdRate, nonNegNumber(existingPayload.fxToUsdRate, 1)) || 1,
    revenue,
    directCosts,
    opex,
    useOfFunds,
  };
  const currency = ['USD', 'EUR', 'GBP'].includes(String(body.currency)) ? String(body.currency) : str(existing.currency, 'USD');
  const { data, error: ue } = await admin
    .from('financial_scenarios')
    .update({
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      description: typeof body.description === 'string' ? body.description : existing.description,
      currency,
      payload: updatedPayload,
      is_hypothetical: true,
      scenario_type: existing.scenario_type || 'planning_projection',
      updated_by: uid,
      updated_at: new Date().toISOString(),
    })
    .eq('id', scenarioId)
    .select('*')
    .single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'financial_scenario_updated', targetType: 'financial_scenario', targetId: scenarioId, summary: `Updated hypothetical financial scenario "${data.name}"` });
  return mapScenario(data);
}

export async function listFundingReadinessReviews() {
  const { data, error } = await adminClient().from('funding_readiness_reviews').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => ({
    id: String(r.id), scenarioId: r.scenario_id ? String(r.scenario_id) : null, title: str(r.title), status: str(r.status),
    checklist: Array.isArray(r.checklist) ? r.checklist : [], requirementsSummary: str(r.requirements_summary),
    internalNotes: str(r.internal_notes), isHypothetical: Boolean(r.is_hypothetical), reviewerId: r.reviewer_id ? String(r.reviewer_id) : null,
    createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  }));
}

export async function createFundingReadinessReview(uid: string, input: Record<string, unknown>) {
  const admin = adminClient();
  if (input.scenarioId) {
    const { data: scenario } = await admin.from('financial_scenarios').select('id').eq('id', String(input.scenarioId)).maybeSingle();
    if (!scenario) throw fail('Financial scenario not found.', 404, 'not_found');
  }
  const checklist = Array.isArray(input.checklist)
    ? input.checklist.map((item: any) => ({ label: String(item?.label || ''), completed: Boolean(item?.completed), evidenceRef: String(item?.evidenceRef || '') }))
    : [];
  const { data, error } = await admin
    .from('funding_readiness_reviews')
    .insert({
      scenario_id: input.scenarioId || null,
      title: input.title,
      status: 'draft',
      checklist,
      requirements_summary: input.requirementsSummary || '',
      internal_notes: input.internalNotes || '',
      is_hypothetical: true,
      created_by: uid,
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'funding_readiness_created', targetType: 'funding_readiness_review', targetId: String(data.id), summary: `Created funding readiness assessment "${input.title}"` });
  return (await listFundingReadinessReviews()).find((r) => r.id === String(data.id));
}

export async function updateFundingReadinessReview(uid: string, id: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('funding_readiness_reviews').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Funding readiness assessment not found.', 404, 'not_found');
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) {
    const next = String(patch.status);
    const current = String(existing.status);
    const allowed: Record<string, string[]> = { draft: ['in_review'], in_review: ['approved', 'draft'], approved: [] };
    if (!allowed[current]?.includes(next)) throw fail(`Invalid funding readiness transition ${current} -> ${next}.`, 409, 'invalid_transition');
    if (next === 'approved' && existing.created_by && String(existing.created_by) === uid) {
      throw fail('The assessment creator cannot approve their own assessment.', 403, 'separation_of_duties');
    }
    update.status = next;
    if (next === 'approved') update.reviewer_id = uid;
  }
  if (patch.title !== undefined) {
    if (String(patch.title).trim().length < 3) throw fail('Title is required.', 400, 'validation_error');
    update.title = String(patch.title).trim();
  }
  if (patch.requirementsSummary !== undefined) update.requirements_summary = String(patch.requirementsSummary).slice(0, 4000);
  if (patch.internalNotes !== undefined) update.internal_notes = String(patch.internalNotes).slice(0, 4000);
  if (patch.checklist !== undefined) {
    if (!Array.isArray(patch.checklist)) throw fail('Checklist must be an array.', 400, 'validation_error');
    update.checklist = patch.checklist.map((item: any) => ({ label: String(item?.label || ''), completed: Boolean(item?.completed), evidenceRef: String(item?.evidenceRef || '') }));
  }
  const { data, error: ue } = await admin.from('funding_readiness_reviews').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'funding_readiness_updated', targetType: 'funding_readiness_review', targetId: id, summary: `Updated funding readiness assessment to ${data.status}` });
  return (await listFundingReadinessReviews()).find((r) => r.id === String(data.id));
}

export async function updateReadiness(uid: string, id: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('enterprise_readiness').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Readiness item missing.', 404, 'not_found');
  const allowed = ['not_started', 'policy_drafted', 'intended_architecture', 'internally_tested', 'external_review_pending', 'not_applicable'];
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) {
    if (!allowed.includes(String(patch.status))) throw fail('Invalid readiness status.', 400, 'invalid_status');
    update.status = patch.status;
  }
  if (typeof patch.honestSummary === 'string') update.honest_summary = patch.honestSummary.trim().slice(0, 1000);
  const { data, error: ue } = await admin.from('enterprise_readiness').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'enterprise_readiness_updated', targetType: 'enterprise_readiness', targetId: id, summary: `Updated enterprise readiness item "${data.topic}"` });
  return mapReadiness(data);
}

export async function addRemediationTask(uid: string, readinessId: string, input: Record<string, unknown>) {
  const admin = adminClient();
  const { data: item } = await admin.from('enterprise_readiness').select('id').eq('id', readinessId).maybeSingle();
  if (!item) throw fail('Readiness item missing.', 404, 'not_found');
  const { data, error } = await admin
    .from('readiness_remediation_tasks')
    .insert({ readiness_id: readinessId, title: input.title, description: input.description || '', status: 'open', owner: input.owner || '', due_date: input.dueDate || '', created_by: uid })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'readiness_remediation_created', targetType: 'readiness_remediation_task', targetId: String(data.id), summary: `Added remediation task "${input.title}"` });
  return { id: String(data.id), readinessId, title: str(data.title), description: str(data.description), status: str(data.status), owner: str(data.owner), dueDate: str(data.due_date), updatedAt: iso(data.updated_at) };
}

export async function updateRemediationTask(uid: string, id: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('readiness_remediation_tasks').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Remediation task not found.', 404, 'not_found');
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) {
    if (!['open', 'in_progress', 'completed'].includes(String(patch.status))) throw fail('Invalid remediation status.', 400, 'invalid_status');
    if (existing.status === 'completed' && patch.status !== 'completed') throw fail('Completed remediation tasks cannot be reopened.', 409, 'invalid_transition');
    update.status = patch.status;
  }
  if (typeof patch.owner === 'string') update.owner = patch.owner.trim();
  if (typeof patch.description === 'string') update.description = patch.description.trim();
  const { data, error: ue } = await admin.from('readiness_remediation_tasks').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'readiness_remediation_updated', targetType: 'readiness_remediation_task', targetId: id, summary: `Updated remediation task to ${data.status}` });
  return { id: String(data.id), readinessId: String(data.readiness_id), title: str(data.title), description: str(data.description), status: str(data.status), owner: str(data.owner), dueDate: str(data.due_date), updatedAt: iso(data.updated_at) };
}

export async function addReadinessReview(uid: string, readinessId: string, input: Record<string, unknown>) {
  const admin = adminClient();
  const { data: item } = await admin.from('enterprise_readiness').select('id,status').eq('id', readinessId).maybeSingle<Row>();
  if (!item) throw fail('Readiness item missing.', 404, 'not_found');
  const action = String(input.action);
  if (!['reviewed', 'approved', 'rejected'].includes(action)) throw fail('Invalid readiness review action.', 400, 'invalid_action');
  if (action === 'approved' && !String(input.notes || '').trim()) throw fail('Review notes are required for an approval record.', 400, 'validation_error');
  const { data, error } = await admin.from('readiness_reviews').insert({ readiness_id: readinessId, action, notes: input.notes || '', actor_id: uid }).select('*').single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'readiness_review_recorded', targetType: 'readiness_review', targetId: String(data.id), summary: `Recorded internal readiness review action: ${action}` });
  return { id: String(data.id), readinessId, action: str(data.action), notes: str(data.notes), actorId: uid, createdAt: iso(data.created_at) };
}

export async function listReadinessLifecycle(readinessId?: string) {
  const admin = adminClient();
  let tasksQ = admin.from('readiness_remediation_tasks').select('*').order('created_at', { ascending: false });
  let reviewsQ = admin.from('readiness_reviews').select('*').order('created_at', { ascending: false });
  if (readinessId) {
    tasksQ = tasksQ.eq('readiness_id', readinessId);
    reviewsQ = reviewsQ.eq('readiness_id', readinessId);
  }
  const [tasks, reviews] = await Promise.all([tasksQ, reviewsQ]);
  return {
    remediationTasks: ((tasks.data || []) as Row[]).map((r) => ({ id: String(r.id), readinessId: String(r.readiness_id), title: str(r.title), description: str(r.description), status: str(r.status), owner: str(r.owner), dueDate: str(r.due_date), updatedAt: iso(r.updated_at) })),
    reviews: ((reviews.data || []) as Row[]).map((r) => ({ id: String(r.id), readinessId: String(r.readiness_id), action: str(r.action), notes: str(r.notes), actorId: r.actor_id ? String(r.actor_id) : null, createdAt: iso(r.created_at) })),
  };
}

export async function updateGovernanceDoc(uid: string, id: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('governance_documents').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Governance doc missing.', 404, 'not_found');
  const update: Row = { updated_at: new Date().toISOString() };
  if (['Not yet supplied', 'Draft prepared', 'Executed & filed'].includes(String(patch.supplyStatus))) update.supply_status = patch.supplyStatus;
  if (typeof patch.notes === 'string') update.notes = patch.notes.trim().slice(0, 1000);
  const { data, error: ue } = await admin.from('governance_documents').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'governance_document_updated', targetType: 'governance_document', targetId: id, summary: `Updated data room document "${data.title}"` });
  return mapDoc(data);
}

export async function updatePitchSection(uid: string, id: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('pitch_deck_sections').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Pitch section missing.', 404, 'not_found');
  const update: Row = { updated_at: new Date().toISOString() };
  if (typeof patch.headline === 'string') update.headline = patch.headline.slice(0, 300);
  if (typeof patch.bodyNotes === 'string') update.body_notes = patch.bodyNotes.slice(0, 3000);
  if (typeof patch.evidenceTag === 'string') update.evidence_tag = patch.evidenceTag.slice(0, 80);
  const { data, error: ue } = await admin.from('pitch_deck_sections').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'pitch_deck_updated', targetType: 'pitch_deck_section', targetId: id, summary: `Updated pitch deck section "${data.title}"` });
  return mapSlide(data);
}

export async function createEvidenceClaim(uid: string, input: Record<string, unknown>) {
  const { data, error } = await adminClient()
    .from('evidence_claims')
    .insert({
      claim_text: input.claimText,
      category: input.category || 'Product',
      classification: input.classification || 'Planning Assumption',
      confidence: input.confidence || 'Medium',
      source_ref: String(input.sourceRef || 'Founder Entry').slice(0, 200),
      approved_for_external: Boolean(input.approvedForExternal),
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'evidence_claim_created', targetType: 'evidence_claim', targetId: String(data.id), summary: 'Added an evidence claim to the registry' });
  return mapClaim(data);
}

export async function createInvestor(uid: string, input: Record<string, unknown>) {
  const { data, error } = await adminClient()
    .from('investor_pipeline')
    .insert({
      fund_name: input.fundName,
      partner_name: String(input.partnerName || '').trim(),
      website: String(input.website || '').trim(),
      thesis: String(input.thesis || '').trim(),
      stage: 'researching',
      follow_up_date: String(input.followUpDate || '').trim(),
      next_action: String(input.nextAction || '').trim(),
      notes: String(input.notes || '').trim(),
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'investor_record_created', targetType: 'investor_pipeline', targetId: String(data.id), summary: `Added investor pipeline record "${input.fundName}"` });
  return mapInvestor(data);
}

export async function updateInvestor(uid: string, id: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('investor_pipeline').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Investor record not found.', 404, 'not_found');
  const validStages = ['researching', 'intro_requested', 'first_meeting', 'diligence', 'passed', 'committed'];
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.stage !== undefined) {
    if (!validStages.includes(String(patch.stage))) throw fail('Invalid investor stage.', 400, 'invalid_stage');
    update.stage = patch.stage;
  }
  if (typeof patch.nextAction === 'string') update.next_action = patch.nextAction.trim();
  if (typeof patch.notes === 'string') update.notes = patch.notes.trim();
  if (typeof patch.followUpDate === 'string') update.follow_up_date = patch.followUpDate.trim();
  const { data, error: ue } = await admin.from('investor_pipeline').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'investor_record_updated', targetType: 'investor_pipeline', targetId: id, summary: `Updated investor pipeline record "${data.fund_name}"` });
  return mapInvestor(data);
}

export async function resetDemoData(uid: string) {
  const admin = adminClient();
  const sample = createSyntheticDemoPilot();
  const { data: existingDemos } = await admin.from('managed_pilots').select('id').eq('is_synthetic_demo', true);
  if (existingDemos && existingDemos.length > 0) {
    await admin.from('managed_pilots').delete().eq('is_synthetic_demo', true);
  }
  const { error } = await admin.from('managed_pilots').insert({
    is_synthetic_demo: true,
    banner_label: sample.bannerLabel,
    title: sample.title,
    client_organization: sample.clientOrganization,
    primary_contact: sample.primaryContact,
    use_case_category: sample.useCaseCategory,
    modality: sample.modality,
    domain_expertise: sample.domainExpertise,
    target_task_count: sample.targetTaskCount,
    completed_task_count: sample.completedTaskCount,
    qa_mode: sample.qaMode,
    sampling_rate_pct: sample.samplingRatePct,
    reviewer_agreement_pct: sample.reviewerAgreementPct,
    revision_count: sample.revisionCount,
    pricing_model: sample.pricingModel,
    estimated_value_usd: 0,
    direct_cost_budget_usd: 0,
    stage_index: sample.stageIndex,
    stage_notes: sample.stageNotes,
    deliverable_format: sample.deliverableFormat,
    closeout_summary: sample.closeoutSummary,
    linked_deliverable_slugs: sample.linkedDeliverableSlugs,
    objectives: 'Synthetic demonstration walkthrough only.',
    scope_summary: 'NOT A REAL CUSTOMER ENGAGEMENT — synthetic data for product demonstration.',
  });
  if (error) throw error;
  const samples = createSampleDeliverables();
  await admin.from('demo_sample_deliverables').upsert(
    samples.map((d) => ({
      slug: d.slug,
      category: d.category,
      title: d.title,
      subtitle: d.subtitle,
      watermark: d.watermark,
      format: d.format,
      record_count_label: d.recordCountLabel,
      summary: d.summary,
      schema_fields: d.schemaFields,
      sample_payload: d.samplePayload,
      is_synthetic: true,
    })),
    { onConflict: 'slug' },
  );
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'part5_demo_reset', targetType: 'synthetic_demo', targetId: 'synthetic_demo_records', summary: 'Restored synthetic demonstration pilot and watermarked sample deliverables' });
  return getPart5Workspace();
}
