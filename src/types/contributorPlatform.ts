import { CompensationModel, ExperienceLevel } from './opportunity';

export type OnboardingStepKey =
  | 'welcome'
  | 'personal'
  | 'background'
  | 'education'
  | 'skills'
  | 'languages'
  | 'experience'
  | 'portfolio'
  | 'review'
  | 'complete';

export interface ContributorEducation {
  id: string;
  institution: string;
  qualification: string;
  fieldOfStudy: string;
  startYear: string;
  completionYear: string;
  currentlyStudying: boolean;
}

export interface ContributorExperience {
  id: string;
  position: string;
  organization: string;
  startDate: string;
  endDate: string;
  currentRole: boolean;
  responsibilities: string;
  achievements: string;
  skillsUsed: string[];
}

export interface ContributorSkill {
  id: string;
  name: string;
  category: string;
  selfDeclaredLevel: 'foundational' | 'proficient' | 'advanced' | 'specialist';
  verificationStatus: 'self_declared' | 'assessed' | 'verified';
}

export type LanguageProficiencyLevel =
  | 'basic'
  | 'conversational'
  | 'professional'
  | 'fluent'
  | 'native';

export interface ContributorLanguage {
  id: string;
  language: string;
  reading: LanguageProficiencyLevel;
  writing: LanguageProficiencyLevel;
  speaking: LanguageProficiencyLevel;
  isNativeOrFluent: boolean;
  translationExperience: string;
}

export interface ContributorDocument {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  kind: 'resume' | 'certification' | 'work_sample';
  uploadState: 'local_only_no_storage_configured' | 'uploaded';
  selectedAt: string;
}

export interface ContributorProfile {
  uid: string;
  legalName: string;
  displayName: string;
  email: string;
  countryCode: string;
  cityOrRegion: string;
  countryEligibilityConfirmed: boolean;
  timezone: string;
  preferredLanguage: string;
  headline: string;
  professionalSummary: string;
  currentProfessionalStatus: string;
  industry: string;
  yearsOfExperience: number | null;
  areasOfExpertise: string[];
  professionalInterests: string[];
  education: ContributorEducation[];
  experience: ContributorExperience[];
  skills: ContributorSkill[];
  languages: ContributorLanguage[];
  documents: ContributorDocument[];
  portfolioUrl: string;
  personalWebsite: string;
  githubUrl: string;
  otherLinks: string[];
  certifications: string[];
  workPreferences: {
    preferredCompensationModels: CompensationModel[];
    weeklyHoursAvailable: string;
    remotePreferred: boolean;
  };
  onboardingCompleted: boolean;
  onboardingCompletedAt: string | null;
  consentAcceptedAt: string | null;
  updatedAt: string;
}

export type IdentityVerificationLifecycleState =
  | 'not_started'
  | 'action_required'
  | 'verification_initiated'
  | 'pending'
  | 'under_review'
  | 'verified'
  | 'failed'
  | 'manual_review_required';

export interface IdentityVerificationCase {
  id: string;
  userId: string;
  accountType: 'contributor' | 'company';
  countryCode: string;
  documentType: string;
  documentProfileId: string | null;
  status: string;
  assuranceLevel: string;
  riskOutcome: string | null;
  extractedFields: Record<string, unknown>;
  correctedFields: Record<string, unknown>;
  consentReference?: string | null;
  decisionDueAt?: string | null;
  decisionOutcome?: string | null;
  submittedAt?: string | null;
  finalDecisionAt?: string | null;
  slaWarnedAt?: string | null;
  submissionCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface IdentityEvidenceRecord {
  id: string;
  case_id: string;
  content_type: string;
  size_bytes: number;
  side: 'front' | 'back' | 'passport' | 'selfie' | 'other';
  encryption_status: string;
  expires_at: string;
  deletion_status: string;
  created_at: string;
}

export interface ContributorVerification {
  uid: string;
  providerName: string;
  providerConfigured: boolean;
  countryCode: string | null;
  selectedDocumentType: 'passport' | 'national_id' | 'drivers_license' | null;
  status: IdentityVerificationLifecycleState;
  providerSessionReference: string | null;
  lastUpdatedAt: string | null;
  reviewerMessage: string | null;
}

export type LinkedInLifecycleState =
  | 'not_submitted'
  | 'pending_review'
  | 'verified'
  | 'rejected'
  | 'action_required';

export interface LinkedInVerification {
  uid: string;
  profileUrl: string;
  ownershipConfirmed: boolean;
  reviewConsentAccepted: boolean;
  status: LinkedInLifecycleState;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewerFeedback: string | null;
}

export type AssessmentCategory =
  | 'General Reasoning'
  | 'Writing and Editing'
  | 'AI Response Evaluation'
  | 'Instruction Following'
  | 'Research and Fact Checking'
  | 'Coding and Software Engineering'
  | 'Mathematics'
  | 'Statistics'
  | 'Finance and Accounting'
  | 'Economics'
  | 'Business Analysis'
  | 'Legal Expertise'
  | 'Healthcare Knowledge'
  | 'Scientific Reasoning'
  | 'Language Proficiency'
  | 'Translation'
  | 'Data Annotation'
  | 'Image Evaluation'
  | 'Audio Evaluation'
  | 'Video Evaluation'
  | 'Domain-Specific Expertise';

export type AssessmentQuestionFormat =
  | 'multiple_choice_single'
  | 'multiple_choice_multi'
  | 'written_response'
  | 'ai_output_comparison'
  | 'fact_checking'
  | 'editing_rewriting'
  | 'coding'
  | 'language'
  | 'domain_specialist';

export interface AssessmentRubricDimension {
  id: string;
  label: string;
  description: string;
}

export interface AssessmentQuestion {
  id: string;
  format: AssessmentQuestionFormat;
  prompt: string;
  instructions: string;
  options?: Array<{ id: string; label: string }>;
  modelOutputA?: string;
  modelOutputB?: string;
  rubricDimensions?: AssessmentRubricDimension[];
  sourceText?: string;
  claimText?: string;
  allowedLanguages?: string[];
  starterCode?: string;
  testSpecification?: string;
  domainContext?: string;
}

export type AssessmentCatalogStatus =
  | 'available'
  | 'in_progress'
  | 'submitted'
  | 'awaiting_evaluation'
  | 'passed'
  | 'not_passed'
  | 'locked';

export interface AssessmentDefinition {
  id: string;
  title: string;
  category: AssessmentCategory;
  description: string;
  requiredForOnboarding: boolean;
  estimatedMinutes: number | null;
  timeLimitMinutes: number | null;
  allowSaveAndResume: boolean;
  retakePolicySummary: string;
  skillsTested: string[];
  formatSummary: string;
  instructions: string[];
  preparationNotes: string[];
  accessibilityNotes: string;
  eligible: boolean;
  eligibilityReason?: string;
  isPracticePreview?: boolean;
  questions: AssessmentQuestion[];
}

export interface AssessmentAnswerPayload {
  questionId: string;
  selectedOptionIds?: string[];
  textResponse?: string;
  comparisonChoice?: 'model_a' | 'model_b' | 'tie';
  rubricScores?: Record<string, string>;
  flaggedIssues?: string[];
  codeLanguage?: string;
  codeText?: string;
  updatedAt: string;
}

export type AssessmentResultStatus =
  | 'in_progress'
  | 'submitted'
  | 'under_evaluation'
  | 'passed'
  | 'not_passed'
  | 'retake_available'
  | 'retake_unavailable'
  | 'cancelled';

export interface AssessmentAttempt {
  attemptId: string;
  assessmentId: string;
  status: AssessmentResultStatus;
  startedAt: string;
  lastSavedAt: string;
  submittedAt: string | null;
  answers: Record<string, AssessmentAnswerPayload>;
  isPracticePreview?: boolean;
}

export interface AssessmentResult {
  attemptId: string;
  assessmentId: string;
  assessmentTitle: string;
  submissionReference: string;
  status: AssessmentResultStatus;
  scoreReleased: boolean;
  officialOutcomeLabel: string;
  feedback: string | null;
  retakeEligible: boolean;
  nextRecommendedAction: string;
  evaluatedAt: string | null;
  isPracticePreview?: boolean;
}

export type ProjectLifecycleStatus =
  | 'invited'
  | 'application_available'
  | 'applied'
  | 'under_review'
  | 'qualification_required'
  | 'training_required'
  | 'qualified'
  | 'active'
  | 'paused'
  | 'completed'
  | 'withdrawn'
  | 'not_selected';

export interface ProjectInvitation {
  id: string;
  projectId: string;
  invitedAt: string;
  expiresAt: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  projectTitle?: string;
  organizationName?: string;
  message?: string;
  emailDeliveryConfigured?: boolean;
}

export interface ProjectQualification {
  projectId: string;
  requiredAssessmentIds: string[];
  identityVerificationRequired: boolean;
  trainingCompleted: boolean;
  qualified: boolean;
}

export interface ProjectTrainingStep {
  id: string;
  title: string;
  summary: string;
  body: string;
  examplePrompt?: string;
  exampleEvaluation?: string;
  knowledgeQuestion?: {
    prompt: string;
    options: Array<{ id: string; label: string }>;
  };
}

export interface ProjectTraining {
  projectId: string;
  completedStepIds: string[];
  acknowledgementAccepted: boolean;
  completedAt: string | null;
  steps: ProjectTrainingStep[];
}

export interface Project {
  id: string;
  title: string;
  category: string;
  description: string;
  requiredSkills: string[];
  eligibilityRequirements: string[];
  countryRestrictions: string[];
  compensationModel: CompensationModel;
  compensationRate: number | null;
  currency: string;
  expectedDuration: string | null;
  expectedTimeCommitment: string | null;
  requiredAssessments: string[];
  qualityExpectations: string[];
  instructions: string[];
  termsSummary: string;
  status: ProjectLifecycleStatus;
  isPracticePreview?: boolean;
}

export type TaskFormatType =
  | 'ai_response_ranking'
  | 'response_comparison'
  | 'ai_response_evaluation'
  | 'fact_checking'
  | 'prompt_creation'
  | 'prompt_improvement'
  | 'written_response_generation'
  | 'editing_rewriting'
  | 'coding_evaluation'
  | 'mathematics_evaluation'
  | 'image_annotation'
  | 'image_comparison'
  | 'audio_transcription_evaluation'
  | 'video_annotation'
  | 'translation_localization'
  | 'classification_structured_annotation'
  | 'specialist_professional_evaluation';

export type TaskStatus =
  | 'available'
  | 'accepted'
  | 'in_progress'
  | 'submitted'
  | 'awaiting_review'
  | 'approved'
  | 'revision_required';

export interface Task {
  id: string;
  projectId: string;
  projectTitle: string;
  title: string;
  format: TaskFormatType;
  instructions: string[];
  requiredSkills: string[];
  compensationModel: CompensationModel;
  compensationRate: number | null;
  currency: string;
  qualityCriteria: string[];
  estimatedMinutes: number | null;
  deadlineAt: string | null;
  submissionExpectations: string[];
  supportingMaterial: string[];
  isPracticeExercise: boolean;
  payload: Record<string, unknown>;
}

export interface TaskAssignment {
  taskId: string;
  contributorUid: string;
  status: TaskStatus;
  acceptedAt: string | null;
  updatedAt: string;
}

export interface TaskSubmission {
  id: string;
  taskId: string;
  taskTitle: string;
  projectId: string;
  projectTitle: string;
  submissionReference: string;
  status: 'draft' | 'submitted' | 'awaiting_review' | 'approved' | 'revision_required';
  responsePayload: Record<string, unknown>;
  reviewerFeedback: string | null;
  submittedAt: string | null;
  updatedAt: string;
  isPracticeExercise: boolean;
}

export type TimeSessionState =
  | 'not_started'
  | 'running'
  | 'paused'
  | 'submitted'
  | 'awaiting_approval'
  | 'approved'
  | 'disputed';

export interface TimeEvent {
  id: string;
  sessionId: string;
  eventType: 'started' | 'paused' | 'resumed' | 'ended' | 'submitted';
  clientTimestamp: string;
  serverRecordedAt: string | null;
}

export interface TimeSession {
  id: string;
  projectId: string;
  projectTitle: string;
  taskId: string | null;
  taskTitle: string | null;
  compensationModel: CompensationModel;
  state: TimeSessionState;
  startedAt: string | null;
  endedAt: string | null;
  activeSeconds: number;
  approvedSeconds: number | null;
  events: TimeEvent[];
  isPracticePreview: boolean;
  ruleNotice: string;
}

export type EarningStatus =
  | 'estimated'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'payable'
  | 'paid'
  | 'adjustment';

export interface EarningEntry {
  id: string;
  projectId: string;
  projectTitle: string;
  sourceType: 'task_submission' | 'time_session' | 'adjustment';
  sourceReferenceId: string;
  compensationType: CompensationModel;
  amount: number;
  currency: string;
  status: EarningStatus;
  recordedAt: string;
  paymentReference: string | null;
}

export interface EarningsSummary {
  currency: string;
  estimated: number;
  submitted: number;
  underReview: number;
  approved: number;
  payable: number;
  paid: number;
  adjustments: number;
}

export type PayoutStatus =
  | 'not_eligible'
  | 'pending'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'on_hold'
  | 'requires_action';

export interface PayoutRecord {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  methodSummary: string;
  initiatedAt: string;
  settledAt: string | null;
  statusNote: string | null;
}

export type NotificationCategory =
  | 'assessment'
  | 'verification'
  | 'project'
  | 'task'
  | 'time_earnings'
  | 'payment'
  | 'security';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  title: string;
  summary: string;
  detail: string;
  actionHref?: string;
  read: boolean;
  createdAt: string;
}

export type SupportTicketCategory =
  | 'assessment'
  | 'account'
  | 'project'
  | 'task'
  | 'compensation'
  | 'verification'
  | 'general';

export interface SupportTicket {
  id: string;
  referenceNumber: string;
  subject: string;
  category: SupportTicketCategory;
  description: string;
  status: 'draft_local_preview' | 'submitted' | 'in_review' | 'resolved';
  attachmentNames: string[];
  createdAt: string;
  updatedAt: string;
  responses: Array<{
    id: string;
    author: string;
    body: string;
    createdAt: string;
    authorRole?: string;
  }>;
}

export interface ContributorPreference {
  preferredLanguage: string;
  timezone: string;
  countryCode: string;
  notifications: {
    emailUpdates: boolean;
    platformAlerts: boolean;
    assessmentUpdates: boolean;
    projectUpdates: boolean;
    paymentUpdates: boolean;
  };
  privacy: {
    profileMatchingConsent: boolean;
    dataExportRequestedAt: string | null;
    accountDeletionRequestedAt: string | null;
  };
}

export interface OnboardingProgressSummary {
  overallPercent: number;
  categories: Array<{
    id: string;
    label: string;
    completed: boolean;
    detail: string;
    href: string;
  }>;
}

export type ContributorExperienceLevel = ExperienceLevel;
