export type ManagedPilotStage =
  | '01_enquiry'
  | '02_discovery'
  | '03_scope_definition'
  | '04_commercial_quotation'
  | '05_contributor_requirements'
  | '06_pilot_approval'
  | '07_cohort_calibration'
  | '08_task_allocation'
  | '09_active_production'
  | '10_quality_consensus'
  | '11_final_delivery'
  | '12_closeout_expansion';

export const MANAGED_PILOT_STAGES: Array<{
  key: ManagedPilotStage;
  label: string;
  owner: string;
  gateRequirement: string;
}> = [
  { key: '01_enquiry', label: '01. Enterprise Enquiry', owner: 'Founder / Commercial', gateRequirement: 'Organization brief received via /request-pilot or CRM.' },
  { key: '02_discovery', label: '02. Technical Discovery', owner: 'AI Ops Lead', gateRequirement: 'Data modality, domains, and failure modes documented.' },
  { key: '03_scope_definition', label: '03. Scope & Rubric Design', owner: 'Quality Architect', gateRequirement: 'Acceptance rubric, taxonomy, and sampling rate agreed.' },
  { key: '04_commercial_quotation', label: '04. Commercial Quotation', owner: 'Orvantis Commercial', gateRequirement: 'Draft quotation modeled with target gross margin & legal checklist.' },
  { key: '05_contributor_requirements', label: '05. Contributor Qualification', owner: 'Talent Ops', gateRequirement: 'Required Skills Passport, language, and assessment pass score set.' },
  { key: '06_pilot_approval', label: '06. Pilot Sign-Off', owner: 'Customer Sponsor', gateRequirement: 'Customer brief & rubric signed off prior to batch release.' },
  { key: '07_cohort_calibration', label: '07. Cohort Calibration', owner: 'Quality Reviewer', gateRequirement: 'Gold-standard calibration batch completed above agreement threshold.' },
  { key: '08_task_allocation', label: '08. Task Allocation', owner: 'Ops Console', gateRequirement: 'Production items routed to qualified non-conflicted specialists.' },
  { key: '09_active_production', label: '09. Active Production', owner: 'Contributors', gateRequirement: 'Submissions authored with explicit time/task audit trail.' },
  { key: '10_quality_consensus', label: '10. Quality & Consensus QA', owner: 'Independent QA', gateRequirement: 'Dual review & arbitration completed with zero self-approval.' },
  { key: '11_final_delivery', label: '11. Final Dataset Delivery', owner: 'Data Delivery', gateRequirement: 'Schema-validated JSONL/CSV bundle + QA report packaged.' },
  { key: '12_closeout_expansion', label: '12. Closeout & Expansion', owner: 'Customer Success', gateRequirement: 'Post-pilot retrospective and Model B transition assessment.' },
];

export interface PilotMilestone {
  id: string;
  pilotId: string;
  title: string;
  description: string;
  dueDate: string;
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  sortOrder: number;
  updatedAt: string;
}

export interface PilotContributor {
  id: string;
  pilotId: string;
  contributorId: string;
  displayName: string;
  roleLabel: string;
  status: string;
  updatedAt: string;
}

export interface PilotRisk {
  id: string;
  pilotId: string;
  title: string;
  description: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  status: 'open' | 'mitigated' | 'closed';
  isBlocker: boolean;
  owner: string;
  updatedAt: string;
}

export interface PilotFeedback {
  id: string;
  pilotId: string;
  rating: number;
  feedback: string;
  submittedByLabel: string;
  sourceLabel: string;
  createdAt: string;
}

export interface PilotReview {
  id: string;
  pilotId: string;
  action: 'submitted' | 'approved' | 'changes_requested' | 'closed';
  notes: string;
  actorId: string | null;
  createdAt: string;
}

export interface PilotLifecycle {
  pilot: ManagedPilotRecord & { objectives?: string; scopeSummary?: string };
  milestones: PilotMilestone[];
  contributors: PilotContributor[];
  risks: PilotRisk[];
  feedback: PilotFeedback[];
  reviews: PilotReview[];
}

export interface ManagedPilotRecord {
  id: string;
  isSyntheticDemo: boolean;
  bannerLabel: string;
  title: string;
  clientOrganization: string;
  primaryContact: string;
  useCaseCategory: string;
  modality: 'Text / Reasoning' | 'Code' | 'Multimodal' | 'Audio / Speech' | 'Finance / Business';
  domainExpertise: string[];
  targetTaskCount: number;
  completedTaskCount: number;
  qaMode: 'single_review' | 'double_review' | 'consensus_review';
  samplingRatePct: number;
  reviewerAgreementPct: number | null;
  revisionCount: number;
  pricingModel: 'fixed_pilot' | 'per_task' | 'hourly_managed';
  estimatedValueUsd: number;
  directCostBudgetUsd: number;
  stageIndex: number;
  stageNotes: string;
  deliverableFormat: 'JSONL + QA Summary' | 'CSV + Rubric Matrix' | 'Parquet + Audit Manifest';
  closeoutSummary: string;
  linkedDeliverableSlugs: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SampleDeliverableItem {
  id: string;
  slug: string;
  category:
    | 'SFT & Prompt Engineering'
    | 'RLHF & Preference'
    | 'Model Evaluation'
    | 'Coding & STEM'
    | 'Multilingual & Domain'
    | 'QA & Governance';
  title: string;
  subtitle: string;
  watermark: 'OPPSIFT DEMONSTRATION MATERIAL — SYNTHETIC DATA';
  format: 'JSONL' | 'JSON' | 'CSV Preview' | 'Markdown Report';
  recordCountLabel: string;
  summary: string;
  schemaFields: string[];
  samplePayload: string;
}

export interface CustomerSegment {
  id: string;
  name: string;
  idealBuyerTitle: string;
  typicalWorkloads: string[];
  primaryPainPoint: string;
  pilotEntryOffer: string;
}

export type InterviewResearchStatus = 'planned' | 'scheduled' | 'completed' | 'synthesized';

export interface CustomerInterviewRecord {
  id: string;
  segmentId: string;
  organizationType: string;
  respondentRole: string;
  region: string;
  researchStatus: InterviewResearchStatus;
  consentRecorded: boolean;
  interviewDate: string;
  problemSeverity: 'low' | 'moderate' | 'high' | 'critical';
  willingnessToEvaluatePilot: 'undetermined' | 'no' | 'exploring' | 'yes';
  answers: {
    currentWorkflow: string;
    qaBottlenecks: string;
    vendorFrustrations: string;
    domainExpertiseNeeds: string;
    securityRequirements: string;
    pricingSensitivity: string;
  };
  keyInsights: string;
  createdAt: string;
}

export const VALIDATION_EVIDENCE_STAGES = [
  '01. Unvalidated Assumption',
  '02. Desk Research & Market Signals',
  '03. Problem Discovery Completed',
  '04. Solution Concept Validated',
  '05. Active Design-Partner Interest',
  '06. Written Pilot Scope Approved',
  '07. Paid Pilot Contract Executed',
  '08. Pilot Successfully Delivered',
  '09. Repeat Contract / Account Expansion',
] as const;

export interface ValidationEvidenceItem {
  id: string;
  hypothesis: string;
  segmentName: string;
  stageIndex: number;
  supportingNote: string;
  evidenceRef: string;
  updatedAt: string;
}

export const CRM_PIPELINE_STAGES = [
  '01. Target Identified',
  '02. Research Completed',
  '03. Warm Intro / Contact Found',
  '04. Initial Outreach Logged',
  '05. Discovery Call Scheduled',
  '06. Discovery Completed',
  '07. Technical Scoping',
  '08. Rubric & Sample Review',
  '09. Draft Quotation Issued',
  '10. Security / Procurement Review',
  '11. Legal / MSA Review',
  '12. Pilot Approved',
  '13. Active Delivery',
  '14. Won / Closed Lost',
] as const;

export interface CrmOrganization {
  id: string;
  name: string;
  segment: string;
  country: string;
  website: string;
  aiFocus: string;
  notes: string;
  createdAt: string;
}

export interface CrmContact {
  id: string;
  organizationId: string;
  fullName: string;
  roleTitle: string;
  email: string;
  channel: string;
  createdAt: string;
}

export interface CrmOpportunity {
  id: string;
  organizationId: string;
  title: string;
  stageIndex: number;
  outcome: 'open' | 'won' | 'closed_lost';
  estimatedValueUsd: number;
  probabilityPct: number;
  nextAction: string;
  owner: string;
  updatedAt: string;
}

export interface CrmNote {
  id: string;
  organizationId: string | null;
  opportunityId: string | null;
  noteType: 'internal_note' | 'finding' | 'relationship_history';
  noteText: string;
  createdBy: string | null;
  createdAt: string;
}

export interface CrmFollowUp {
  id: string;
  opportunityId: string;
  dueDate: string;
  taskSummary: string;
  completed: boolean;
}

export interface CommercialService {
  id: string;
  name: string;
  category: string;
  pricingUnit: 'per_task' | 'hourly' | 'fixed_pilot' | 'retainer_month';
  indicativeRangeLabel: string;
  includedQa: string;
  notes: string;
}

export interface CommercialQuotation {
  id: string;
  quotationCode: string;
  status: 'draft_quotation' | 'proposal_preview' | 'internal_review';
  disclaimer: 'DRAFT QUOTATION / PROPOSAL PREVIEW — NOT A SIGNED CONTRACT OR TAX INVOICE';
  clientOrganization: string;
  useCaseTitle: string;
  currency: 'USD' | 'EUR' | 'GBP';
  pricingModel: 'per_task' | 'hourly' | 'fixed_pilot';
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
  timelineWeeks: number;
  deliverableFormat: string;
  legalChecklist: {
    msaReviewed: boolean;
    dpaReviewed: boolean;
    ipClauseConfirmed: boolean;
    paymentTermsConfirmed: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export type CurrencyCode = 'USD' | 'EUR' | 'GBP';

export interface FinancialScenario {
  id: 'conservative' | 'base' | 'growth';
  name: string;
  description: string;
  currency: CurrencyCode;
  fxToUsdRate: number;
  // 8 Revenue Models (monthly volumes & average prices in USD baseline)
  revenue: {
    managedPilotCountPerMonth: number;
    managedPilotAvgPriceUsd: number;
    perTaskVolumePerMonth: number;
    perTaskAvgPriceUsd: number;
    hourlyExpertHoursPerMonth: number;
    hourlyExpertBillRateUsd: number;
    platformFeeMonthlyGmvUsd: number;
    platformFeeTakeRatePct: number;
    subscriptionRetainerAccounts: number;
    subscriptionRetainerMonthlyUsd: number;
    assessmentQualificationsPerMonth: number;
    assessmentFeeUsd: number;
    customRubricSetupCountPerMonth: number;
    customRubricSetupFeeUsd: number;
    enterpriseManagedAccounts: number;
    enterpriseManagedMonthlyUsd: number;
  };
  // 9 Direct Cost Lines
  directCosts: {
    contributorPayoutPct: number;
    qaReviewerCostPct: number;
    arbitrationEscalationPct: number;
    assessmentGradingMonthlyUsd: number;
    kycVerificationsPerMonth: number;
    identityKycUnitUsd: number;
    paymentProcessingFeePct: number;
    storageBandwidthMonthlyUsd: number;
    apiInfraMonthlyUsd: number;
    supportOpsMonthlyUsd: number;
  };
  // Operating Expenses & Unit Economics
  opex: {
    monthlyEngineeringUsd: number;
    monthlyProductOpsUsd: number;
    monthlySalesGtmUsd: number;
    monthlyLegalComplianceUsd: number;
    startingCashUsd: number;
    targetRaiseUsd: number;
    cacUsd: number;
    expectedRepeatProjects: number;
  };
  useOfFunds: {
    engineeringAndInfraPct: number;
    complianceKycAndLegalPct: number;
    enterpriseGtmAndPilotsPct: number;
    qualityOpsAndSupportPct: number;
    workingCapitalReservePct: number;
  };
  updatedAt: string;
}

export type ReadinessStatus =
  | 'not_started'
  | 'policy_drafted'
  | 'intended_architecture'
  | 'internally_tested'
  | 'external_review_pending'
  | 'not_applicable';

export interface EnterpriseReadinessItem {
  id: string;
  topicNumber: number;
  category: 'Security' | 'Privacy' | 'Legal & IP' | 'Procurement' | 'Risk Register';
  topic: string;
  claimLayer: 'Policy' | 'Intended Control' | 'Internally Tested Control';
  status: ReadinessStatus;
  owner: string;
  honestSummary: string;
  artifactLink: string;
  updatedAt: string;
}

export interface GovernanceDocumentItem {
  id: string;
  folderCode: string;
  title: string;
  category: 'Corporate Formation' | 'Equity & Cap Table' | 'IP & Contracts' | 'Financial & Risk';
  supplyStatus: 'Not yet supplied' | 'Draft prepared' | 'Executed & filed';
  owner: string;
  notes: string;
  updatedAt: string;
}

export interface PitchDeckSection {
  id: string;
  order: number;
  title: string;
  headline: string;
  bodyNotes: string;
  evidenceTag: string;
}

export interface InvestorEvidenceClaim {
  id: string;
  claimText: string;
  category: 'Product' | 'Architecture' | 'Commercial' | 'Market' | 'Financial';
  classification:
    | 'Verified Fact'
    | 'Modeled Estimate'
    | 'Planning Assumption'
    | 'Roadmap Item'
    | 'Unknown / Pending';
  confidence: 'High' | 'Medium' | 'Low';
  sourceRef: string;
  approvedForExternal: boolean;
}

export interface InvestorPipelineRecord {
  id: string;
  fundName: string;
  partnerName: string;
  website: string;
  thesis: string;
  stage: 'researching' | 'intro_requested' | 'first_meeting' | 'diligence' | 'passed' | 'committed';
  followUpDate: string;
  nextAction: string;
  notes: string;
  createdAt: string;
}

export interface TractionLedgerSnapshot {
  registeredContributorsReal: number | null;
  verifiedContributorsReal: number | null;
  enterpriseLeadsReal: number | null;
  designPartnersSigned: number | null;
  activePaidPilots: number | null;
  completedPaidProjects: number | null;
  recognizedRevenueUsd: number | null;
  lastAuditedAt: string | null;
  auditNote: string;
}

export interface UnconfiguredProviderItem {
  id: string;
  providerCategory: string;
  recommendedTarget: string;
  configurationStatus: 'Unconfigured — Pre-Production';
  envVarsRequired: string[];
  activationRule: string;
}

export interface Part5CommercialWorkspace {
  managedPilots: ManagedPilotRecord[];
  sampleDeliverables: SampleDeliverableItem[];
  customerSegments: CustomerSegment[];
  interviews: CustomerInterviewRecord[];
  validationEvidence: ValidationEvidenceItem[];
  crmOrganizations: CrmOrganization[];
  crmContacts: CrmContact[];
  crmOpportunities: CrmOpportunity[];
  crmFollowUps: CrmFollowUp[];
  commercialServices: CommercialService[];
  quotations: CommercialQuotation[];
  financialScenarios: FinancialScenario[];
  enterpriseReadiness: EnterpriseReadinessItem[];
  governanceDocuments: GovernanceDocumentItem[];
  pitchDeckSections: PitchDeckSection[];
  evidenceClaims: InvestorEvidenceClaim[];
  investors: InvestorPipelineRecord[];
  traction: TractionLedgerSnapshot;
  unconfiguredProviders: UnconfiguredProviderItem[];
}
