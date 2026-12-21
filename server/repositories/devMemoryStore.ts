import crypto from 'node:crypto';
import { Opportunity } from '../../src/types/opportunity';
import type { AssessmentAttempt, AssessmentResult } from '../../src/types/contributorPlatform';
import {
  AdminAssessmentDefinition,
  AdminAuditEvent,
  AdminDisputeRecord,
  AdminPlatformSettings,
  AdminQuestionBankItem,
  AdminVerificationQueueItem,
  CompanyDataset,
  CompanyInvitationRecord,
  CompanyNotificationCategory,
  CompanyInvoice,
  CompanyNotificationItem,
  CompanyOrganization,
  CompanyProject,
  CompanyQAReviewItem,
  CompanyTaskBatch,
  CompanyTeamInvitation,
  CompanyUserPreferences,
  ContributorPortfolio,
  OrganizationMember,
  PlatformAccountRole,
  PreviewSessionAccount,
} from '../../src/types/platformExtended';
import { IS_PROD } from '../middleware/security';
import type { SupportTicket } from '../../src/types/contributorPlatform';
import { sanitizeAuditMetadata } from '../services/auditLogQuery';

export interface PlatformStoreState {
  accounts: Map<string, PreviewSessionAccount>;
  portfoliosByUid: Map<string, ContributorPortfolio>;
  organizationsById: Map<string, CompanyOrganization>;
  membersByOrgId: Map<string, OrganizationMember[]>;
  organizationStatusEvents: Map<string, Array<Record<string, unknown>>>;
  teamInvitesByOrgId: Map<string, CompanyTeamInvitation[]>;
  projectsById: Map<string, CompanyProject>;
  shortlistedByOrgId: Map<string, Set<string>>;
  projectInvitations: CompanyInvitationRecord[];
  datasetsById: Map<string, CompanyDataset>;
  taskBatchesById: Map<string, CompanyTaskBatch>;
  tasksById: Map<string, Record<string, unknown>>;
  companyTaskAssignments: Map<string, Record<string, unknown>>;
  companyTaskSubmissions: Map<string, Record<string, unknown>>;
  qaReviewsById: Map<string, CompanyQAReviewItem>;
  invoicesByOrgId: Map<string, CompanyInvoice[]>;
  notificationsByOrgId: Map<string, CompanyNotificationItem[]>;
  companyUserPreferencesByUid: Map<string, CompanyUserPreferences>;
  supportTicketsByOrgId: Map<string, SupportTicket[]>;
  questionBank: AdminQuestionBankItem[];
  assessments: AdminAssessmentDefinition[];
  assessmentAttempts: AssessmentAttempt[];
  assessmentResults: AssessmentResult[];
  verificationQueue: AdminVerificationQueueItem[];
  disputes: AdminDisputeRecord[];
  auditLogs: AdminAuditEvent[];
  platformSettings: AdminPlatformSettings;
  publishedOpportunities: Opportunity[];
}

const DEFAULT_SETTINGS: AdminPlatformSettings = {
  platformName: 'OppSift',
  operatingEntity: 'Orvantis Group LLC',
  supportedCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
  supportedCountryCount: 140,
  defaultSamplingRatePercent: 25,
  enforceTwoPersonReviewForEscalations: true,
  previewRegistrationEnabledInDev: !IS_PROD,
  updatedAt: new Date().toISOString(),
};

function createEmptyStore(initialOpportunities: Opportunity[]): PlatformStoreState {
  return {
    accounts: new Map(),
    portfoliosByUid: new Map(),
    organizationsById: new Map(),
    membersByOrgId: new Map(),
  organizationStatusEvents: new Map(),
    teamInvitesByOrgId: new Map(),
    projectsById: new Map(),
    shortlistedByOrgId: new Map(),
    projectInvitations: [],
    datasetsById: new Map(),
    taskBatchesById: new Map(),
    tasksById: new Map(),
    companyTaskAssignments: new Map(),
    companyTaskSubmissions: new Map(),
    qaReviewsById: new Map(),
    invoicesByOrgId: new Map(),
    notificationsByOrgId: new Map(),
    companyUserPreferencesByUid: new Map(),
    supportTicketsByOrgId: new Map(),
    questionBank: [],
    assessments: [],
    assessmentAttempts: [],
    assessmentResults: [],
    verificationQueue: [],
    disputes: [],
    auditLogs: [],
    platformSettings: { ...DEFAULT_SETTINGS },
    publishedOpportunities: initialOpportunities,
  };
}

function seedDevelopmentStore(store: PlatformStoreState): PlatformStoreState {
  if (IS_PROD) return store;

  const now = new Date().toISOString();
  const orgId = 'org-preview-horizon';

  // Fixed development preview accounts (disabled completely in production)
  const devContributor: PreviewSessionAccount = {
    uid: 'dev-preview-contributor',
    email: 'contributor.preview@oppsift.local',
    displayName: 'Alex Morgan (Preview)',
    role: 'contributor',
    accountStatus: 'active',
    countryCode: 'GB',
    isPreviewAccount: true,
    createdAt: now,
  };

  const devCompany: PreviewSessionAccount = {
    uid: 'dev-preview-company',
    email: 'company.preview@oppsift.local',
    displayName: 'Claire Bennett (Preview)',
    role: 'company',
    accountStatus: 'active',
    countryCode: 'US',
    organizationId: orgId,
    organizationName: 'Horizon AI Research (Preview)',
    teamRole: 'owner',
    isPreviewAccount: true,
    createdAt: now,
  };

  const devAdmin: PreviewSessionAccount = {
    uid: 'dev-preview-admin',
    email: 'ops.admin@oppsift.local',
    displayName: 'OppSift Operations Admin (Preview)',
    role: 'admin',
    accountStatus: 'active',
    countryCode: 'US',
    isPreviewAccount: true,
    createdAt: now,
  };

  store.accounts.set(devContributor.uid, devContributor);
  store.accounts.set(devCompany.uid, devCompany);
  store.accounts.set(devAdmin.uid, devAdmin);

  // Sample Preview Contributor Portfolios (explicitly marked isPreviewRecord: true)
  const alexPortfolio: ContributorPortfolio = {
    uid: devContributor.uid,
    slug: 'alex-morgan-preview',
    visibility: 'public',
    theme: 'technical_expert',
    allowCompanyEnquiries: true,
    fullName: 'Alex Morgan (Preview)',
    headline: 'Software & Reasoning Evaluator (Development Preview)',
    country: 'United Kingdom',
    timezone: 'Europe/London',
    languagesSummary: 'English (Native), French (Working Proficiency)',
    availabilityStatus: 'available_now',
    executiveBio:
      'In-memory development preview portfolio illustrating how specialist contributors showcase verified skills, structured AI evaluation case studies, domain expertise, and redacted deliverables to prospective companies.',
    valueProposition:
      'Clear code diagnostics, HTTP/API rubric verification, and reproducible factual auditing.',
    focusAreas: ['Code Review', 'Model Response Evaluation', 'Factual Verification'],
    domainTags: ['Software Engineering', 'API Architecture', 'Technical Writing'],
    aiWorkflowExperience: [
      'Side-by-side comparison',
      'Code review',
      'Software engineering evaluation',
      'Fact-checking',
    ],
    toolsAndTechnologies: ['TypeScript', 'Python', 'PostgreSQL', 'REST & GraphQL'],
    verifiedBadges: [
      {
        id: 'badge-prev-1',
        label: 'Preview Session Identity (Not Production Verified)',
        category: 'identity',
        status: 'unverified',
      },
      {
        id: 'badge-prev-2',
        label: 'Practice General Evaluation Inspected',
        category: 'assessment',
        status: 'unverified',
      },
    ],
    skillsPassport: [
      {
        id: 'sp-1',
        skillName: 'TypeScript',
        category: 'Engineering',
        source: 'self_declared',
        proficiencyLevel: 'advanced',
        evidenceLabel: 'Self-declared technical skill',
        verifiedAt: null,
      },
      {
        id: 'sp-2',
        skillName: 'Python',
        category: 'Engineering',
        source: 'self_declared',
        proficiencyLevel: 'advanced',
        evidenceLabel: 'Self-declared technical skill',
        verifiedAt: null,
      },
      {
        id: 'sp-3',
        skillName: 'Side-by-Side Comparison',
        category: 'AI Evaluation',
        source: 'self_declared',
        proficiencyLevel: 'specialist',
        evidenceLabel: 'Practice workspace calibration',
        verifiedAt: null,
      },
    ],
    languageMatrix: [
      {
        language: 'English',
        reading: 'Native',
        writing: 'Native',
        speaking: 'Native',
        domainFluency: 'Technical & Engineering',
      },
      {
        language: 'French',
        reading: 'B2 Upper Intermediate',
        writing: 'B1 Intermediate',
        speaking: 'B1 Intermediate',
        domainFluency: 'General Documentation',
      },
    ],
    experienceTimeline: [
      {
        id: 'exp-p-1',
        role: 'Senior Backend Engineer',
        organization: 'Preview Systems Lab',
        period: '2021 – Present',
        impactSummary:
          'Authored typed REST API specifications, automated schema validation, and security review checklists.',
      },
    ],
    caseStudies: [
      {
        id: 'cs-prev-1',
        title: 'API Idempotency Rubric Design & Output Ranking (Sample)',
        domain: 'Software Engineering Evaluation',
        rolePlayed: 'Lead Evaluation Author (Preview)',
        problemStatement:
          'Model responses frequently conflated HTTP 200 status codes with idempotent state safety.',
        approachMethodology:
          'Structured a 4-dimension rubric checking method semantics, retry key design, edge-case handling, and code clarity.',
        deliverableSummary:
          'Annotated side-by-side ranking rationale with sanitized sample code fixes.',
        measurableOutcome:
          'Demonstrates how redacted case studies appear in contributor portfolios.',
        skillsApplied: ['TypeScript', 'Side-by-Side Comparison', 'Fact-checking'],
        redactionConfirmed: true,
      },
    ],
    workSamples: [
      {
        id: 'ws-prev-1',
        title: 'Sanitized Input Validation Review Excerpt',
        sampleType: 'code_excerpt',
        summary: 'Safe hostname parsing sample replacing permissive substring checks.',
        contentOrUrl:
          'function isValidProfileHost(raw: string): boolean {\n  const url = new URL(raw);\n  return url.protocol === "https:" && (url.hostname === "linkedin.com" || url.hostname === "www.linkedin.com");\n}',
        skills: ['TypeScript', 'Security Review'],
      },
    ],
    publications: [],
    education: [
      {
        id: 'edu-p-1',
        institution: 'University Sample (Preview)',
        degree: 'B.Sc.',
        field: 'Computer Science',
        years: '2016 – 2020',
      },
    ],
    certifications: [],
    assessmentHighlights: [
      {
        id: 'ah-1',
        title: 'Practice Calibration: General Reasoning (Non-Official Preview)',
        status: 'Practice inspection available',
        isPreviewRecord: true,
      },
    ],
    externalLinks: [{ label: 'Portfolio Slug Preview', url: 'https://oppsift.example/talent/alex-morgan-preview' }],
    downloads: [],
    preferredEngagementModels: ['Hourly specialist review', 'Task-based evaluation batches'],
    weeklyCapacity: '15–25 hours / week',
    profileViewsCount: null,
    updatedAt: now,
    isPreviewRecord: true,
  };

  const secondaryPortfolio: ContributorPortfolio = {
    ...alexPortfolio,
    uid: 'dev-preview-linguist',
    slug: 'nadia-benali-preview',
    theme: 'researcher_academic',
    fullName: 'Nadia Benali (Preview)',
    headline: 'Multilingual Safety & Fact-Checking Specialist (Preview)',
    country: 'Canada',
    timezone: 'America/Toronto',
    languagesSummary: 'English (Native), French (Native), Arabic (Fluent)',
    domainTags: ['Linguistics & Localization', 'AI Safety', 'Policy Review'],
    aiWorkflowExperience: ['Translation and localization', 'Safety evaluation', 'Red-teaming'],
    toolsAndTechnologies: ['Annotation Taxonomies', 'Bilingual Style Guides'],
    skillsPassport: [
      {
        id: 'sp-l-1',
        skillName: 'Translation and localization',
        category: 'Language',
        source: 'self_declared',
        proficiencyLevel: 'specialist',
        evidenceLabel: 'Self-declared bilingual specialist',
        verifiedAt: null,
      },
      {
        id: 'sp-l-2',
        skillName: 'Safety evaluation',
        category: 'AI Evaluation',
        source: 'self_declared',
        proficiencyLevel: 'advanced',
        evidenceLabel: 'Self-declared rubric skill',
        verifiedAt: null,
      },
    ],
    languageMatrix: [
      { language: 'English', reading: 'Native', writing: 'Native', speaking: 'Native', domainFluency: 'Academic & Safety' },
      { language: 'French', reading: 'Native', writing: 'Native', speaking: 'Native', domainFluency: 'Legal & Localization' },
    ],
    caseStudies: [],
    workSamples: [],
  };

  store.portfoliosByUid.set(alexPortfolio.uid, alexPortfolio);
  store.portfoliosByUid.set(secondaryPortfolio.uid, secondaryPortfolio);

  // Preview Organization
  const previewOrg: CompanyOrganization = {
    id: orgId,
    name: 'Horizon AI Research (Preview)',
    legalEntityName: 'Horizon AI Research Preview Entity',
    industry: 'Artificial Intelligence & Foundation Models',
    website: 'https://horizon-preview.example',
    country: 'United States',
    timezone: 'America/New_York',
    billingCurrency: 'USD',
    billingContactEmail: 'billing.preview@oppsift.local',
    primaryRepresentative: 'Claire Bennett (Preview)',
    verificationStatus: 'pending_review',
    organizationStatus: 'active',
    status: 'active',
    onboardingCompleted: true,
    onboardingStep: 10,
    projectGoals: ['Model response evaluation', 'Code correctness benchmarking'],
    domainFocus: ['Coding & Software Engineering', 'General Reasoning'],
    preferredWorkforceSize: '10–50 specialists',
    securityNotes: 'Preview organization workspace. No live client datasets stored.',
    confidentialityAccepted: true,
    isPreviewRecord: true,
    updatedAt: now,
  };
  store.organizationsById.set(orgId, previewOrg);

  store.membersByOrgId.set(orgId, [
    {
      id: 'mem-1',
      uid: devCompany.uid,
      fullName: 'Claire Bennett (Preview)',
      email: 'company.preview@oppsift.local',
      role: 'owner',
      status: 'active',
      joinedAt: now,
    },
    {
      id: 'mem-2',
      uid: 'dev-preview-qa-lead',
      fullName: 'Marcus Reid (Preview QA Lead)',
      email: 'qa.preview@oppsift.local',
      role: 'reviewer',
      status: 'active',
      joinedAt: now,
    },
  ]);
  store.teamInvitesByOrgId.set(orgId, []);
  store.shortlistedByOrgId.set(orgId, new Set([devContributor.uid]));

  // Preview Company Project
  const previewProject: CompanyProject = {
    id: 'proj-preview-code-eval',
    organizationId: orgId,
    organizationName: previewOrg.name,
    title: 'TypeScript & API Reasoning Calibration (Preview Project)',
    shortDescription:
      'Sample development preview project demonstrating OppSift project workspaces, multi-stage QA reviews, rubric sampling, and contributor invitations.',
    workflowType: 'Code review',
    domains: ['Software Engineering', 'API Architecture'],
    requiredSkills: ['TypeScript', 'Side-by-Side Comparison'],
    requiredLanguages: ['English'],
    eligibleCountries: ['Global (Remote)', 'United Kingdom', 'Canada', 'United States'],
    experienceLevel: 'senior',
    identityVerificationRequired: true,
    linkedInVerificationRequired: false,
    assessmentRequired: true,
    dataTypes: ['Code', 'Text', 'Prompts and completions'],
    datasetId: 'ds-preview-ts-01',
    targetContributorCount: 15,
    visibility: 'qualified_pool',
    startDate: '2026-12-20',
    endDate: '2027-02-28',
    expectedWeeklyHours: 20,
    milestones: [
      {
        id: 'ms-1',
        title: 'Calibration Batch Sign-off',
        dueDate: '2027-01-10',
        deliverableSummary: 'Complete double-review calibration across initial sample batch.',
        status: 'in_progress',
      },
      {
        id: 'ms-2',
        title: 'Final Benchmark Delivery',
        dueDate: '2027-02-20',
        deliverableSummary: 'Export reviewed evaluations after consensus checks.',
        status: 'pending',
      },
    ],
    compensationModel: 'hourly',
    rateAmount: null,
    currency: 'USD',
    estimatedTaskCount: 250,
    estimatedHoursTotal: 120,
    calculatedBudgetCap: null,
    qualityMode: 'double_review',
    samplingPercentage: 30,
    rubricCriteria: ['Factual correctness', 'API semantics accuracy', 'Patch safety'],
    confidentialityAgreed: true,
    ipTermsAgreed: true,
    status: 'under_review',
    createdAt: now,
    updatedAt: now,
    isPreviewRecord: true,
  };
  store.projectsById.set(previewProject.id, previewProject);

  // Preview Dataset
  const previewDataset: CompanyDataset = {
    id: 'ds-preview-ts-01',
    organizationId: orgId,
    name: 'API Idempotency Prompt Suite (Preview Metadata)',
    projectId: previewProject.id,
    projectTitle: previewProject.title,
    dataTypes: ['Prompts and completions', 'Code'],
    schemaSummary: '{ prompt_id: string, language: string, candidate_a: string, candidate_b: string }',
    itemCount: 50,
    version: 'v1.0-preview',
    retentionDays: 90,
    piiRedactionPolicy: 'No end-user PII allowed; synthetic engineering prompts only.',
    status: 'schema_validated',
    createdAt: now,
    isPreviewRecord: true,
  };
  store.datasetsById.set(previewDataset.id, previewDataset);

  // Preview Task Batch
  store.taskBatchesById.set('batch-prev-1', {
    id: 'batch-prev-1',
    projectId: previewProject.id,
    title: 'Batch 01 — HTTP & REST Calibration Prompts',
    totalItems: 25,
    completedItems: 4,
    inReviewItems: 2,
    status: 'in_review',
    createdAt: now,
  });

  // Preview QA Review Item
  store.qaReviewsById.set('qa-prev-1', {
    id: 'qa-prev-1',
    projectId: previewProject.id,
    projectTitle: previewProject.title,
    taskTitle: 'Evaluate HTTP Idempotency Model Responses',
    submissionReference: 'PRV-RANK-001',
    contributorUid: devContributor.uid,
    contributorName: alexPortfolio.fullName,
    submittedAt: now,
    qualityMode: 'double_review',
    status: 'pending_review',
    rubricScores: { 'Factual correctness': 4, 'API semantics accuracy': 4, 'Patch safety': 5 },
    reviewerUid: null,
    reviewerNotes: '',
    responseExcerpt:
      'Candidate A accurately distinguishes PUT/DELETE semantics from POST idempotency keys, while Candidate B falsely claims all endpoints return 200 OK.',
    isPreviewRecord: true,
  });

  store.invoicesByOrgId.set(orgId, []);
  store.supportTicketsByOrgId.set(orgId, []);
  store.notificationsByOrgId.set(orgId, [
    {
      id: 'cnotif-1',
      category: 'system',
      title: 'Company Preview Workspace Active',
      body: 'You are viewing the Company Workspace in local development preview mode. Create projects, inspect QA workflows, and test talent matching safely in memory.',
      href: '/company/projects/new',
      read: false,
      createdAt: now,
      eventKey: 'seed:preview-workspace-active',
    },
  ]);

  // Admin Question Bank & Assessments
  store.questionBank.push(
    {
      id: 'qb-prev-1',
      domain: 'AI Response Evaluation',
      format: 'ai_comparison',
      difficulty: 'intermediate',
      prompt: 'Evaluate two technical explanations of SQL indexing for clarity, correctness, and edge cases.',
      rubricNotes: 'Award full marks only when write-amplification trade-offs are identified.',
      tags: ['SQL', 'Rubrics', 'Comparison'],
      status: 'approved',
      updatedAt: now,
    },
    {
      id: 'qb-prev-2',
      domain: 'Coding & Software Engineering',
      format: 'coding',
      difficulty: 'advanced',
      prompt: 'Identify the open-redirect vulnerability in the provided URL parser and rewrite safely.',
      rubricNotes: 'Must reject protocol-relative // URLs and enforce allowlisted hostnames.',
      tags: ['Security', 'TypeScript'],
      status: 'approved',
      updatedAt: now,
    },
  );

  store.assessments.push({
    id: 'adm-assm-prev-1',
    title: 'Practice Calibration: General Reasoning & AI Output Evaluation',
    category: 'AI Response Evaluation',
    version: '1.0-preview',
    passingScorePercent: 80,
    timeLimitMinutes: 30,
    status: 'published',
    questionIds: ['qb-prev-1', 'qb-prev-2'],
    updatedAt: now,
  });

  store.assessmentAttempts.push({
    attemptId: 'att-prev-1',
    assessmentId: 'adm-assm-prev-1',
    status: 'under_evaluation',
    startedAt: now,
    lastSavedAt: now,
    submittedAt: now,
    answers: {
      'qb-prev-1': { questionId: 'qb-prev-1', textResponse: 'Preview answer for grading queue.', updatedAt: now },
      'qb-prev-2': { questionId: 'qb-prev-2', textResponse: 'Preview code review answer.', updatedAt: now },
    },
  });
  store.assessmentResults.push({
    attemptId: 'att-prev-1',
    assessmentId: 'adm-assm-prev-1',
    assessmentTitle: 'Practice Calibration: General Reasoning & AI Output Evaluation',
    submissionReference: 'PREV-ATT1',
    status: 'under_evaluation',
    scoreReleased: false,
    officialOutcomeLabel: 'Awaiting evaluation',
    feedback: 'Your written responses are awaiting review.',
    retakeEligible: true,
    nextRecommendedAction: 'Wait for reviewer feedback.',
    evaluatedAt: null,
  });

  store.verificationQueue.push(
    {
      id: 'vq-prev-1',
      subjectType: 'company_organization',
      subjectId: orgId,
      subjectName: previewOrg.name,
      detailLabel: 'Organization legitimacy & representative check (Preview)',
      status: 'pending_review',
      submittedAt: now,
      reviewerNotes: '',
    },
    {
      id: 'vq-prev-2',
      subjectType: 'contributor_linkedin',
      subjectId: devContributor.uid,
      subjectName: alexPortfolio.fullName,
      detailLabel: 'Public LinkedIn profile consistency review (Preview)',
      status: 'pending_review',
      submittedAt: now,
      reviewerNotes: '',
    },
  );

  store.disputes.push({
    id: 'disp-prev-1',
    reference: 'DSP-PRV-001',
    category: 'quality_review',
    partiesSummary: 'Preview Contributor vs. Preview Reviewer Rubric Calibration',
    status: 'open',
    summary: 'Sample escalation record demonstrating OppSift two-person quality dispute resolution.',
    updatedAt: now,
  });

  return store;
}

let singletonStore: PlatformStoreState | null = null;
let singletonInitialOpportunities: Opportunity[] = [];

export function getPlatformStore(initialOpportunities: Opportunity[] = []): PlatformStoreState {
  if (!singletonStore) {
    singletonInitialOpportunities = initialOpportunities;
    singletonStore = seedDevelopmentStore(createEmptyStore(initialOpportunities));
  }
  return singletonStore;
}

/** Preview/test helper: restore the seeded in-memory store in place. */
export function resetPlatformStore(): PlatformStoreState {
  if (!singletonStore) return getPlatformStore();
  const fresh = seedDevelopmentStore(createEmptyStore(singletonInitialOpportunities));
  Object.assign(singletonStore, fresh);
  return singletonStore;
}

export function defaultCompanyUserPreferences(): CompanyUserPreferences {
  return {
    inAppNotifications: true,
    emailNotifications: true,
    notificationCategories: {
      project: true,
      quality: true,
      talent: true,
      billing: true,
      system: true,
    },
    timezone: 'UTC',
    dateFormat: 'locale',
    updatedAt: new Date().toISOString(),
  };
}

export function getCompanyUserPreferences(
  store: PlatformStoreState,
  uid: string,
): CompanyUserPreferences {
  const existing = store.companyUserPreferencesByUid.get(uid);
  if (existing) return existing;
  return defaultCompanyUserPreferences();
}

export function pushCompanyNotification(
  store: PlatformStoreState,
  orgId: string,
  input: {
    category: CompanyNotificationCategory;
    title: string;
    body: string;
    href: string;
    eventKey?: string;
  },
): CompanyNotificationItem | null {
  const list = store.notificationsByOrgId.get(orgId) || [];
  if (input.eventKey && list.some((item) => item.eventKey === input.eventKey)) {
    return null;
  }
  const item: CompanyNotificationItem = {
    id: `cnotif-${crypto.randomBytes(4).toString('hex')}`,
    category: input.category,
    title: input.title,
    body: input.body,
    href: input.href,
    read: false,
    createdAt: new Date().toISOString(),
    ...(input.eventKey ? { eventKey: input.eventKey } : {}),
  };
  store.notificationsByOrgId.set(orgId, [item, ...list]);
  return item;
}

export function recordAuditEvent(
  store: PlatformStoreState,
  event: {
    actorUid: string;
    actorEmail: string;
    actorRole: PlatformAccountRole;
    action: string;
    targetType: string;
    targetId: string;
    summary: string;
    requestId?: string;
    metadata?: Record<string, unknown>;
  },
) {
  const entry: AdminAuditEvent = {
    id: `aud-${crypto.randomBytes(5).toString('hex')}`,
    actorUid: event.actorUid,
    actorEmail: event.actorEmail,
    actorRole: event.actorRole,
    action: event.action,
    targetType: event.targetType,
    targetId: event.targetId,
    summary: event.summary,
    requestId: event.requestId || 'unknown',
    metadata: sanitizeAuditMetadata(event.metadata),
    createdAt: new Date().toISOString(),
  };
  store.auditLogs.unshift(entry);
  if (store.auditLogs.length > 500) {
    store.auditLogs.pop();
  }
  return entry;
}
