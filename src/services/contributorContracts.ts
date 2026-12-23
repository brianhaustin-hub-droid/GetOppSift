import { AccountType, RegisterPayload, UserProfile } from '../types/auth';
import {
  AssessmentAttempt,
  AssessmentDefinition,
  AssessmentResult,
  ContributorPreference,
  ContributorProfile,
  ContributorVerification,
  IdentityVerificationCase,
  IdentityEvidenceRecord,
  EarningEntry,
  EarningsSummary,
  LinkedInVerification,
  NotificationItem,
  PayoutRecord,
  Project,
  ProjectInvitation,
  ProjectQualification,
  ProjectTraining,
  SupportTicket,
  Task,
  TaskAssignment,
  TaskSubmission,
  TimeSession,
} from '../types/contributorPlatform';
import {
  Opportunity,
  OpportunityFilterState,
  PaginatedOpportunitiesResponse,
} from '../types/opportunity';

export interface ServiceResult<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
  requiresBackendConnection?: boolean;
}

export interface AuthAdapter {
  getCurrentUser(): Promise<UserProfile | null>;
  signInWithGoogle(accountType?: AccountType, organizationName?: string): Promise<UserProfile>;
  signInWithEmail(email: string, password: string, rememberMe: boolean): Promise<UserProfile>;
  registerWithEmail(payload: RegisterPayload): Promise<UserProfile>;
  logout(): Promise<void>;
}

export interface ContributorProfileService {
  getProfile(): Promise<ServiceResult<ContributorProfile>>;
  updateProfile(patch: Partial<ContributorProfile>): Promise<ServiceResult<ContributorProfile>>;
}

export interface VerificationService {
  getIdentityVerification(): Promise<ServiceResult<ContributorVerification>>;
  initiateIdentitySession(countryCode: string, docType: 'passport' | 'national_id' | 'drivers_license'): Promise<ServiceResult<ContributorVerification>>;
  getIdentityCase(): Promise<ServiceResult<IdentityVerificationCase | null>>;
  getIdentityCaseContext(): Promise<ServiceResult<{ case: IdentityVerificationCase | null; encryptionAvailable: boolean }>>;
  createIdentityCase(countryCode: string, documentType: string, consentReference?: string): Promise<ServiceResult<IdentityVerificationCase>>;
  submitIdentityExtracted(caseId: string, extracted: Record<string, unknown>, corrected: Record<string, unknown>, mrzValid?: boolean, nameConsistent?: boolean, imageQualitySufficient?: boolean): Promise<ServiceResult<IdentityVerificationCase>>;
  recordIdentityStructural(caseId: string, mrzValid: boolean): Promise<ServiceResult<IdentityVerificationCase>>;
  getIdentityRegistry(): Promise<ServiceResult<{ countries: any[]; profiles: any[]; supportLevels: Record<string, string> }>>;
  listIdentityDeletions(): Promise<ServiceResult<any[]>>;
  deleteIdentityData(): Promise<ServiceResult<{ receiptReference: string; categories: string[] }>>;
  uploadIdentityEvidence(caseId: string, side: string, filename: string, contentType: string, dataBase64: string): Promise<ServiceResult<any>>;
  listIdentityEvidence(caseId: string): Promise<ServiceResult<{ records: IdentityEvidenceRecord[]; encryptionAvailable: boolean }>>;
  getLinkedInVerification(): Promise<ServiceResult<LinkedInVerification>>;
  submitLinkedInVerification(payload: {
    profileUrl: string;
    ownershipConfirmed: boolean;
    reviewConsentAccepted: boolean;
  }): Promise<ServiceResult<LinkedInVerification>>;
}

export interface AssessmentService {
  listAssessments(): Promise<ServiceResult<AssessmentDefinition[]>>;
  listAttempts(): Promise<ServiceResult<AssessmentAttempt[]>>;
  listResults(): Promise<ServiceResult<AssessmentResult[]>>;
  startAttempt(assessmentId: string): Promise<ServiceResult<AssessmentAttempt>>;
  saveAttemptDraft(attemptId: string, answers: AssessmentAttempt['answers']): Promise<ServiceResult<AssessmentAttempt>>;
  submitAttempt(attemptId: string): Promise<ServiceResult<AssessmentResult>>;
}

export interface OpportunityService {
  searchContributorOpportunities(filters: OpportunityFilterState): Promise<PaginatedOpportunitiesResponse>;
  getSavedOpportunityIds(): Promise<string[]>;
  toggleSavedOpportunity(opportunityId: string): Promise<string[]>;
  expressInterest(opportunity: Opportunity): Promise<ServiceResult<{ recorded: boolean }>>;
}

export interface ProjectService {
  listProjects(): Promise<ServiceResult<Project[]>>;
  getProject(projectId: string): Promise<ServiceResult<Project | null>>;
  listInvitations(): Promise<ServiceResult<ProjectInvitation[]>>;
  respondInvitation(invitationId: string, action: 'accept' | 'decline'): Promise<ServiceResult<ProjectInvitation>>;
  getQualification(projectId: string): Promise<ServiceResult<ProjectQualification | null>>;
  getTraining(projectId: string): Promise<ServiceResult<ProjectTraining | null>>;
  completeTrainingStep(projectId: string, stepId: string): Promise<ServiceResult<ProjectTraining>>;
  completeTrainingOnboarding(projectId: string): Promise<ServiceResult<ProjectTraining>>;
  applyToProject(projectId: string): Promise<ServiceResult<Project>>;
}

export interface TaskService {
  listTasks(): Promise<ServiceResult<Array<{ task: Task; assignment: TaskAssignment }>>>;
  getTask(taskId: string): Promise<ServiceResult<{ task: Task; assignment: TaskAssignment } | null>>;
  acceptTask(taskId: string): Promise<ServiceResult<TaskAssignment>>;
}

export interface SubmissionService {
  listSubmissions(): Promise<ServiceResult<TaskSubmission[]>>;
  saveTaskDraft(taskId: string, responsePayload: Record<string, unknown>): Promise<ServiceResult<TaskSubmission>>;
  submitTask(taskId: string, responsePayload: Record<string, unknown>): Promise<ServiceResult<TaskSubmission>>;
}

export interface TimeTrackingService {
  listSessions(): Promise<ServiceResult<TimeSession[]>>;
  startSession(projectId: string, taskId: string | null): Promise<ServiceResult<TimeSession>>;
  pauseSession(sessionId: string): Promise<ServiceResult<TimeSession>>;
  resumeSession(sessionId: string): Promise<ServiceResult<TimeSession>>;
  endSession(sessionId: string, submitForApproval?: boolean): Promise<ServiceResult<TimeSession>>;
}

export interface EarningsService {
  getSummary(): Promise<ServiceResult<EarningsSummary>>;
  listLedger(): Promise<ServiceResult<EarningEntry[]>>;
}

export interface PaymentService {
  listPayouts(): Promise<ServiceResult<PayoutRecord[]>>;
  getProviderReadiness(): Promise<{
    configured: boolean;
    supportedCurrencies: string[];
    countryNotice: string;
  }>;
}

export interface NotificationService {
  listNotifications(): Promise<ServiceResult<NotificationItem[]>>;
  markAsRead(id: string): Promise<ServiceResult<NotificationItem[]>>;
  markAllAsRead(): Promise<ServiceResult<NotificationItem[]>>;
}

export interface SupportService {
  listTickets(): Promise<ServiceResult<SupportTicket[]>>;
  createTicket(input: {
    subject: string;
    category: SupportTicket['category'];
    description: string;
    attachmentNames: string[];
  }): Promise<ServiceResult<SupportTicket>>;
}

export interface PreferencesService {
  getPreferences(): Promise<ServiceResult<ContributorPreference>>;
  updatePreferences(patch: Partial<ContributorPreference>): Promise<ServiceResult<ContributorPreference>>;
}

export interface ContributorPlatformAdapter {
  isPreviewSession: boolean;
  profile: ContributorProfileService;
  verification: VerificationService;
  assessments: AssessmentService;
  opportunities: OpportunityService;
  projects: ProjectService;
  tasks: TaskService;
  submissions: SubmissionService;
  timeTracking: TimeTrackingService;
  earnings: EarningsService;
  payments: PaymentService;
  notifications: NotificationService;
  support: SupportService;
  preferences: PreferencesService;
}
