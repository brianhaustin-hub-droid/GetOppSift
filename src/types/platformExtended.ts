export type PlatformAccountRole = 'contributor' | 'company' | 'admin';

export type CompanyTeamRole =
  | 'owner'
  | 'admin'
  | 'project_manager'
  | 'reviewer'
  | 'billing_manager'
  | 'viewer';

export interface PreviewSessionAccount {
  uid: string;
  email: string;
  displayName: string;
  role: PlatformAccountRole;
  accountStatus?: 'active' | 'suspended';
  countryCode: string;
  organizationId?: string;
  organizationName?: string;
  teamRole?: CompanyTeamRole;
  isPreviewAccount: boolean;
  createdAt: string;
}

export type SkillVerificationSource =
  | 'self_declared'
  | 'assessment_tested'
  | 'verified_credential'
  | 'project_qualification';

export interface SkillPassportItem {
  id: string;
  skillName: string;
  category: string;
  source: SkillVerificationSource;
  proficiencyLevel: 'foundational' | 'intermediate' | 'advanced' | 'specialist';
  evidenceLabel: string;
  verifiedAt: string | null;
}

export type PortfolioThemeKey =
  | 'clean_professional'
  | 'technical_expert'
  | 'researcher_academic'
  | 'creative_specialist'
  | 'finance_professional';

export type PortfolioVisibility = 'public' | 'unlisted' | 'private';

export interface PortfolioCaseStudy {
  id: string;
  title: string;
  domain: string;
  rolePlayed: string;
  problemStatement: string;
  approachMethodology: string;
  deliverableSummary: string;
  measurableOutcome: string;
  skillsApplied: string[];
  redactionConfirmed: boolean;
  externalUrl?: string;
}

export interface PortfolioWorkSample {
  id: string;
  title: string;
  sampleType: 'writing' | 'code_excerpt' | 'evaluation_critique' | 'design_document' | 'link';
  summary: string;
  contentOrUrl: string;
  skills: string[];
}

export interface PortfolioCertification {
  id: string;
  title: string;
  issuer: string;
  year: string;
  credentialId?: string;
  verificationUrl?: string;
}

export interface PortfolioPublication {
  id: string;
  title: string;
  venue: string;
  year: string;
  url?: string;
  summary: string;
}

export interface PortfolioDownloadItem {
  id: string;
  label: string;
  fileType: 'CV' | 'Resume' | 'Credential Summary' | 'Research Paper';
  fileName: string;
  updatedAt: string;
}

export interface ContributorPortfolio {
  uid: string;
  slug: string;
  visibility: PortfolioVisibility;
  theme: PortfolioThemeKey;
  allowCompanyEnquiries: boolean;
  // Section A: Hero Identity
  fullName: string;
  headline: string;
  country: string;
  timezone: string;
  languagesSummary: string;
  availabilityStatus: 'available_now' | 'limited_availability' | 'unavailable';
  // Section B: Executive Summary
  executiveBio: string;
  valueProposition: string;
  focusAreas: string[];
  // Section C: Domain Expertise
  domainTags: string[];
  aiWorkflowExperience: string[];
  toolsAndTechnologies: string[];
  // Section D: Verified Credentials (server-tracked)
  verifiedBadges: Array<{
    id: string;
    label: string;
    category: 'assessment' | 'identity' | 'linkedin' | 'project_qualification';
    status: 'verified' | 'unverified';
  }>;
  // Section E: Skills & Competencies
  skillsPassport: SkillPassportItem[];
  // Section F: Language Matrix
  languageMatrix: Array<{
    language: string;
    reading: string;
    writing: string;
    speaking: string;
    domainFluency: string;
  }>;
  // Section G: Work Experience Timeline
  experienceTimeline: Array<{
    id: string;
    role: string;
    organization: string;
    period: string;
    impactSummary: string;
  }>;
  // Section H: Project & AI Training Case Studies
  caseStudies: PortfolioCaseStudy[];
  // Section I: Work Samples
  workSamples: PortfolioWorkSample[];
  // Section J: Publications & Research
  publications: PortfolioPublication[];
  // Section K: Education
  education: Array<{
    id: string;
    institution: string;
    degree: string;
    field: string;
    years: string;
  }>;
  // Section L: Certifications & Licenses
  certifications: PortfolioCertification[];
  // Section M: Assessment Highlights
  assessmentHighlights: Array<{
    id: string;
    title: string;
    status: string;
    isPreviewRecord: boolean;
  }>;
  // Section N: External Links
  externalLinks: Array<{ label: string; url: string }>;
  // Section O: Downloads (metadata only)
  downloads: PortfolioDownloadItem[];
  // Section P: Engagement & Enquiry Preferences
  preferredEngagementModels: string[];
  weeklyCapacity: string;
  profileViewsCount: number | null;
  updatedAt: string;
  isPreviewRecord?: boolean;
}

export interface OrganizationMember {
  id: string;
  uid: string;
  fullName: string;
  email: string;
  role: CompanyTeamRole;
  status: 'active' | 'invited' | 'suspended';
  joinedAt: string;
}

export interface CompanyTeamInvitation {
  id: string;
  email: string;
  role: CompanyTeamRole;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: string;
}

export interface CompanyOrganization {
  id: string;
  name: string;
  legalEntityName: string;
  industry: string;
  website: string;
  country: string;
  timezone: string;
  billingCurrency: string;
  billingContactEmail: string;
  primaryRepresentative: string;
  verificationStatus: 'unverified' | 'pending_review' | 'verified' | 'action_required';
  organizationStatus?: 'active' | 'suspended';
  status?: 'active' | 'suspended';
  onboardingCompleted: boolean;
  onboardingStep: number;
  projectGoals: string[];
  domainFocus: string[];
  preferredWorkforceSize: string;
  securityNotes: string;
  confidentialityAccepted: boolean;
  settings?: Record<string, unknown>;
  billingSettings?: Record<string, unknown>;
  isPreviewRecord?: boolean;
  updatedAt: string;
}

export type ProjectWorkflowType =
  | 'Data annotation'
  | 'Image labeling'
  | 'Video annotation'
  | 'Audio transcription'
  | 'Text classification'
  | 'Entity recognition'
  | 'Prompt writing'
  | 'Response evaluation'
  | 'Side-by-side comparison'
  | 'RLHF ranking'
  | 'Fact-checking'
  | 'Red-teaming'
  | 'Safety evaluation'
  | 'Code review'
  | 'Software engineering evaluation'
  | 'Mathematical reasoning'
  | 'Translation and localization'
  | 'Domain expert review'
  | 'Custom AI workflow';

export type ProjectQualityMode =
  | 'single_review'
  | 'double_review'
  | 'multiple_review'
  | 'consensus'
  | 'escalation';

export type CompanyProjectStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'active'
  | 'paused'
  | 'completed'
  | 'archived';

export interface ProjectMilestoneItem {
  id: string;
  title: string;
  dueDate: string;
  deliverableSummary: string;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface CompanyProject {
  id: string;
  organizationId: string;
  organizationName: string;
  title: string;
  shortDescription: string;
  workflowType: ProjectWorkflowType;
  domains: string[];
  requiredSkills: string[];
  requiredLanguages: string[];
  eligibleCountries: string[];
  experienceLevel: 'entry' | 'intermediate' | 'senior' | 'specialist';
  identityVerificationRequired: boolean;
  linkedInVerificationRequired: boolean;
  assessmentRequired: boolean;
  dataTypes: string[];
  datasetId: string | null;
  targetContributorCount: number;
  visibility: 'public' | 'invite_only' | 'qualified_pool';
  startDate: string;
  endDate: string;
  expectedWeeklyHours: number;
  milestones: ProjectMilestoneItem[];
  compensationModel: 'hourly' | 'task_based';
  rateAmount: number | null;
  currency: string;
  estimatedTaskCount: number;
  estimatedHoursTotal: number;
  calculatedBudgetCap: number | null;
  qualityMode: ProjectQualityMode;
  samplingPercentage: number;
  rubricCriteria: string[];
  confidentialityAgreed: boolean;
  ipTermsAgreed: boolean;
  status: CompanyProjectStatus;
  createdAt: string;
  updatedAt: string;
  isPreviewRecord?: boolean;
}

export interface ContributorMatchCandidate {
  uid: string;
  displayName: string;
  portfolioSlug: string;
  headline: string;
  country: string;
  languages: string[];
  skills: string[];
  availabilityStatus?: 'available_now' | 'limited_availability' | 'unavailable';
  domains?: string[];
  verifiedCredentialCount: number;
  assessmentsPassedCount: number;
  matchReasons: string[];
  missingCriteria: string[];
  shortlisted: boolean;
  invitedToProjectIds: string[];
  isPreviewRecord?: boolean;
}

export interface CompanyContributorProfile {
  uid: string;
  portfolioSlug: string;
  visibility: 'public' | 'unlisted';
  fullName: string;
  headline: string;
  country: string;
  timezone: string;
  languagesSummary: string;
  availabilityStatus: 'available_now' | 'limited_availability' | 'unavailable';
  executiveBio: string;
  valueProposition: string;
  focusAreas: string[];
  domainTags: string[];
  aiWorkflowExperience: string[];
  toolsAndTechnologies: string[];
  verifiedBadges: Array<{
    label: string;
    category: string;
    status: 'verified' | 'unverified';
  }>;
  skills: Array<{
    skillName: string;
    category: string;
    source: string;
    proficiencyLevel: string;
    evidenceLabel: string;
    verifiedAt: string | null;
  }>;
  languages: Array<{
    language: string;
    reading: string;
    writing: string;
    speaking: string;
    domainFluency: string;
  }>;
  experienceTimeline: Array<{
    id: string;
    role: string;
    organization: string;
    period: string;
    impactSummary: string;
  }>;
  caseStudies: Array<{
    id: string;
    title: string;
    domain: string;
    rolePlayed: string;
    deliverableSummary: string;
    measurableOutcome: string;
    skillsApplied: string[];
  }>;
  workSamples: Array<{
    id: string;
    title: string;
    sampleType: string;
    summary: string;
    skills: string[];
  }>;
  education: Array<{ id: string; institution: string; degree: string; field: string; years: string }>;
  certifications: Array<{ id: string; title: string; issuer: string; year: string }>;
  preferredEngagementModels: string[];
  weeklyCapacity: string;
  updatedAt: string;
  isPreviewRecord?: boolean;
}

export interface CompanyInvitationRecord {
  id: string;
  projectId: string;
  projectTitle: string;
  contributorUid: string;
  contributorName: string;
  message: string;
  status: 'sent' | 'accepted' | 'declined' | 'withdrawn';
  sentAt: string;
}

export interface CompanyDataset {
  id: string;
  organizationId: string;
  name: string;
  projectId: string | null;
  projectTitle: string;
  dataTypes: string[];
  schemaSummary: string;
  itemCount: number;
  version: string;
  retentionDays: number;
  piiRedactionPolicy: string;
  status: 'registered_metadata' | 'schema_validated' | 'archived';
  createdAt: string;
  updatedAt?: string;
  isPreviewRecord?: boolean;
}

export interface CompanyTaskBatch {
  id: string;
  projectId: string;
  title: string;
  totalItems: number;
  completedItems: number;
  inReviewItems: number;
  status: 'draft' | 'open' | 'in_review' | 'completed';
  createdAt: string;
}

export interface CompanyQAReviewItem {
  id: string;
  submissionId?: string | null;
  taskId?: string | null;
  projectId: string;
  projectTitle: string;
  taskTitle: string;
  submissionReference: string;
  contributorUid: string;
  contributorName: string;
  submittedAt: string;
  qualityMode: ProjectQualityMode;
  status: 'pending_review' | 'approved' | 'revision_requested' | 'rejected' | 'escalated';
  rubricScores: Record<string, number>;
  reviewerUid: string | null;
  reviewerNotes: string;
  responseExcerpt: string;
  responsePayload?: Record<string, unknown>;
  isPreviewRecord?: boolean;
}

export interface CompanyInvoice {
  id: string;
  invoiceNumber: string;
  organizationId: string;
  periodLabel: string;
  amount: number;
  currency: string;
  status: 'draft' | 'issued' | 'paid' | 'pending_review';
  issuedAt: string;
  dueDate: string;
  isPreviewRecord?: boolean;
}

export type CompanyNotificationCategory = 'project' | 'quality' | 'talent' | 'billing' | 'system';

export interface CompanyNotificationItem {
  id: string;
  category: CompanyNotificationCategory;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: string;
  eventKey?: string;
}

export interface CompanyUserPreferences {
  inAppNotifications: boolean;
  emailNotifications: boolean;
  notificationCategories: Record<CompanyNotificationCategory, boolean>;
  timezone: string;
  dateFormat: 'locale' | 'iso';
  updatedAt: string;
}

export interface CompanyAnalyticsMetrics {
  projectsTotal: number;
  projectsActive: number;
  projectsCompleted: number;
  projectsByStatus: Array<{ status: string; count: number }>;
  tasksCreated: number;
  tasksInProgress: number;
  tasksCompleted: number;
  contributorAssignments: number;
  submissionsTotal: number;
  submittedDeliverables: number;
  approvedDeliverables: number;
  pendingReviews: number;
  revisionRequests: number;
  rejectedReviews: number;
  datasetsTotal: number;
  datasetsArchived: number;
  billableActivity: null;
}

export interface CompanyAnalyticsSummary {
  period: { from: string | null; to: string | null; label: string };
  filters: {
    projectId: string;
    status: string;
    domain: string;
  };
  hasData: boolean;
  metrics: CompanyAnalyticsMetrics;
  reviewDistribution: Array<{ status: string; label: string; count: number }>;
  filterOptions: {
    projects: Array<{ id: string; title: string; status: string }>;
    statuses: string[];
    domains: string[];
  };
  financialNotice: string;
}

export interface AdminAuditEvent {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: PlatformAccountRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  requestId: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminQuestionBankItem {
  id: string;
  domain: string;
  format:
    | 'multiple_choice'
    | 'written_critique'
    | 'ai_comparison'
    | 'fact_checking'
    | 'coding'
    | 'language';
  difficulty: 'foundational' | 'intermediate' | 'advanced' | 'specialist';
  prompt: string;
  rubricNotes: string;
  tags: string[];
  status: 'draft' | 'approved' | 'archived';
  updatedAt: string;
}

export interface AdminAssessmentDefinition {
  id: string;
  title: string;
  category: string;
  version: string;
  passingScorePercent: number;
  timeLimitMinutes: number | null;
  status: 'draft' | 'published' | 'archived';
  questionIds: string[];
  updatedAt: string;
}

export interface AdminVerificationQueueItem {
  id: string;
  subjectType: 'contributor_linkedin' | 'contributor_identity' | 'company_organization';
  subjectId: string;
  subjectName: string;
  detailLabel: string;
  status: 'pending_review' | 'verified' | 'rejected' | 'action_required';
  submittedAt: string;
  reviewerNotes: string;
}

export interface AdminDisputeRecord {
  id: string;
  reference: string;
  category: 'quality_review' | 'time_approval' | 'payout' | 'project_terms';
  partiesSummary: string;
  status: 'open' | 'investigating' | 'resolved' | 'closed';
  summary: string;
  resolutionNotes?: string;
  updatedAt: string;
}

export interface AdminPlatformSettings {
  platformName: string;
  operatingEntity: string;
  supportedCurrencies: string[];
  supportedCountryCount: number;
  defaultSamplingRatePercent: number;
  enforceTwoPersonReviewForEscalations: boolean;
  previewRegistrationEnabledInDev: boolean;
  updatedAt: string;
}
