import type { ContributorProfile, IdentityVerificationCase } from '../types/contributorPlatform';
import type { ContributorPlatformAdapter, ServiceResult } from './contributorContracts';
import { fetchPublishedOpportunities } from './opportunitiesService';

function ok<T>(data: T): ServiceResult<T> {
  return { ok: true, data };
}

function fail<T>(message: string, code = 'backend/error'): ServiceResult<T> {
  return { ok: false, error: { code, message } };
}

function emptyProfile(uid = '', email = ''): ContributorProfile {
  return {
    uid,
    legalName: '',
    displayName: '',
    email,
    countryCode: '',
    cityOrRegion: '',
    countryEligibilityConfirmed: false,
    timezone: 'UTC',
    preferredLanguage: 'English',
    headline: '',
    professionalSummary: '',
    currentProfessionalStatus: '',
    industry: '',
    yearsOfExperience: null,
    areasOfExpertise: [],
    professionalInterests: [],
    education: [],
    experience: [],
    skills: [],
    languages: [],
    documents: [],
    portfolioUrl: '',
    personalWebsite: '',
    githubUrl: '',
    otherLinks: [],
    certifications: [],
    workPreferences: {
      preferredCompensationModels: [],
      weeklyHoursAvailable: '',
      remotePreferred: true,
    },
    onboardingCompleted: false,
    onboardingCompletedAt: null,
    consentAcceptedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

type ApiEnvelope = Record<string, unknown> & { ok?: boolean; error?: { message?: string; code?: string } };

async function api<T>(
  token: string | null,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<ServiceResult<T>> {
  if (!token) return fail<T>('Sign in to use the contributor workspace.', 'auth/required');
  try {
    const res = await fetch(path, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as ApiEnvelope | null;
    if (!res.ok || !json || json.ok === false) {
      return fail<T>(
        json?.error?.message || 'The request could not be completed.',
        json?.error?.code || `http_${res.status}`,
      );
    }
    return { ok: true, data: json as unknown as T };
  } catch (error) {
    return fail<T>(error instanceof Error ? error.message : 'Network error.', 'network_error');
  }
}

/**
 * Persistent contributor adapter. Every method calls the Express API with the
 * signed-in Supabase access token. No data is stored in the browser.
 */
export function createProductionBoundaryAdapter(
  uid = '',
  email = '',
  token: string | null = null,
): ContributorPlatformAdapter {
  return {
    isPreviewSession: false,
    profile: {
      getProfile: async () => {
        const res = await api<{ profile: ContributorProfile }>(token, '/api/v1/contributor/profile');
        return res.ok && res.data ? ok(res.data.profile) : fail(res.error?.message || 'Profile unavailable.');
      },
      updateProfile: async (patch) => {
        const res = await api<{ profile: ContributorProfile }>(token, '/api/v1/contributor/profile', {
          method: 'PUT',
          body: patch,
        });
        return res.ok && res.data ? ok(res.data.profile) : fail(res.error?.message || 'Profile update failed.');
      },
    },
    verification: {
      getIdentityVerification: async () => {
        const res = await api<{ verification: Awaited<ReturnType<ContributorPlatformAdapter['verification']['getIdentityVerification']>> extends ServiceResult<infer T> ? T : never }>(
          token,
          '/api/v1/contributor/verification/identity',
        );
        return res.ok && res.data ? ok(res.data.verification) : fail(res.error?.message || 'Verification unavailable.');
      },
      initiateIdentitySession: async (countryCode, docType) => {
        const res = await api<{ verification: Parameters<typeof ok>[0] }>(
          token,
          '/api/v1/contributor/verification/identity/session',
          { method: 'POST', body: { countryCode, documentType: docType } },
        );
        return res.ok && res.data
          ? ok(res.data.verification as never)
          : fail(res.error?.message || 'Unable to start verification.');
      },
      deleteIdentityData: async () => {
        const res = await api<{ receiptReference: string; categories: string[] }>(
          token,
          '/api/v1/contributor/verification/identity/delete',
          { method: 'POST', body: {} },
        );
        return res.ok && res.data ? ok(res.data) : fail(res.error?.message || 'Unable to delete identity data.');
      },
      getIdentityCase: async () => {
        const res = await api<{ case: IdentityVerificationCase | null }>(token, '/api/v1/contributor/verification/identity/case');
        return res.ok && res.data ? ok(res.data.case) : fail(res.error?.message || 'Case unavailable.');
      },
      getIdentityCaseContext: async () => {
        const res = await api<{ case: IdentityVerificationCase | null; encryptionAvailable?: boolean }>(
          token,
          '/api/v1/contributor/verification/identity/case',
        );
        return res.ok && res.data
          ? ok({ case: res.data.case || null, encryptionAvailable: Boolean(res.data.encryptionAvailable) })
          : fail(res.error?.message || 'Case unavailable.');
      },
      createIdentityCase: async (countryCode, documentType, consentReference) => {
        const res = await api<{ case: IdentityVerificationCase }>(token, '/api/v1/contributor/verification/identity/case', {
          method: 'POST',
          body: { countryCode, documentType, consentReference },
        });
        return res.ok && res.data ? ok(res.data.case) : fail(res.error?.message || 'Unable to create case.');
      },
      submitIdentityExtracted: async (caseId, extracted, corrected, idempotencyKey) => {
        // Check results are computed on the server; only the entered fields are sent.
        const res = await api<{ case: IdentityVerificationCase }>(token, `/api/v1/contributor/verification/identity/case/${caseId}/extracted`, {
          method: 'POST',
          body: { extracted, corrected, ...(idempotencyKey ? { idempotencyKey } : {}) },
        });
        return res.ok && res.data ? ok(res.data.case) : fail(res.error?.message || 'Unable to submit extracted data.');
      },
      recordIdentityStructural: async (caseId) => {
        const res = await api<{ case: IdentityVerificationCase }>(token, `/api/v1/contributor/verification/identity/case/${caseId}/structural`, {
          method: 'POST',
          body: {},
        });
        return res.ok && res.data ? ok(res.data.case) : fail(res.error?.message || 'Unable to record structural validation.');
      },
      getIdentityRegistry: async () => {
        const res = await api<{ registry: { countries: any[]; profiles: any[]; supportLevels: Record<string, string> } }>(
          token,
          '/api/v1/contributor/verification/identity/countries',
        );
        return res.ok && res.data ? ok(res.data.registry) : fail(res.error?.message || 'Registry unavailable.');
      },
      listIdentityDeletions: async () => {
        const res = await api<{ receipts: any[] }>(token, '/api/v1/contributor/verification/identity/deletions');
        return res.ok && res.data ? ok(res.data.receipts) : fail(res.error?.message || 'Deletions unavailable.');
      },
      uploadIdentityEvidence: async (caseId, side, filename, contentType, dataBase64) => {
        const res = await api<{ record: any }>(token, `/api/v1/contributor/verification/identity/case/${caseId}/evidence`, {
          method: 'POST',
          body: { side, filename, contentType, dataBase64 },
        });
        return res.ok && res.data ? ok(res.data.record) : fail(res.error?.message || 'Evidence upload unavailable.');
      },
      listIdentityEvidence: async (caseId) => {
        const res = await api<{ records: any[]; encryptionAvailable: boolean }>(
          token,
          `/api/v1/contributor/verification/identity/case/${caseId}/evidence`,
        );
        return res.ok && res.data
          ? ok({ records: res.data.records || [], encryptionAvailable: Boolean(res.data.encryptionAvailable) })
          : fail(res.error?.message || 'Evidence status unavailable.');
      },
      getLinkedInVerification: async () => {
        const res = await api<{ verification: Parameters<typeof ok>[0] }>(
          token,
          '/api/v1/contributor/verification/linkedin',
        );
        return res.ok && res.data
          ? ok(res.data.verification as never)
          : fail(res.error?.message || 'LinkedIn verification unavailable.');
      },
      submitLinkedInVerification: async (payload) => {
        const res = await api<{ verification: Parameters<typeof ok>[0] }>(
          token,
          '/api/v1/contributor/verification/linkedin',
          { method: 'POST', body: payload },
        );
        return res.ok && res.data
          ? ok(res.data.verification as never)
          : fail(res.error?.message || 'LinkedIn verification submission failed.');
      },
    },
    assessments: {
      listAssessments: async () => {
        const res = await api<{ assessments: never[] }>(token, '/api/v1/contributor/assessments');
        return res.ok && res.data ? ok(res.data.assessments) : fail(res.error?.message || 'Assessments unavailable.');
      },
      listAttempts: async () => {
        const res = await api<{ attempts: never[] }>(token, '/api/v1/contributor/assessments');
        return res.ok && res.data ? ok(res.data.attempts) : fail(res.error?.message || 'Attempts unavailable.');
      },
      listResults: async () => {
        const res = await api<{ results: never[] }>(token, '/api/v1/contributor/assessment-results');
        return res.ok && res.data ? ok(res.data.results) : fail(res.error?.message || 'Results unavailable.');
      },
      startAttempt: async (assessmentId) => {
        const res = await api<{ attempt: never }>(token, `/api/v1/contributor/assessments/${assessmentId}/attempts`, {
          method: 'POST',
        });
        return res.ok && res.data ? ok(res.data.attempt) : fail(res.error?.message || 'Unable to start assessment.');
      },
      saveAttemptDraft: async (attemptId, answers) => {
        const res = await api<{ attempt: never }>(token, `/api/v1/contributor/assessment-attempts/${attemptId}`, {
          method: 'PATCH',
          body: { answers },
        });
        return res.ok && res.data ? ok(res.data.attempt) : fail(res.error?.message || 'Unable to save draft.');
      },
      submitAttempt: async (attemptId) => {
        const res = await api<{ result: never }>(token, `/api/v1/contributor/assessment-attempts/${attemptId}/submit`, {
          method: 'POST',
          body: { answers: {} },
        });
        return res.ok && res.data ? ok(res.data.result) : fail(res.error?.message || 'Unable to submit assessment.');
      },
    },
    opportunities: {
      searchContributorOpportunities: fetchPublishedOpportunities,
      getSavedOpportunityIds: async () => {
        const res = await api<{ savedIds: string[] }>(token, '/api/v1/contributor/opportunities/saved');
        return res.ok && res.data ? res.data.savedIds : [];
      },
      toggleSavedOpportunity: async (opportunityId) => {
        const res = await api<{ savedIds: string[] }>(
          token,
          `/api/v1/contributor/opportunities/${opportunityId}/saved`,
          { method: 'POST' },
        );
        return res.ok && res.data ? res.data.savedIds : [];
      },
      expressInterest: async (opportunity) => {
        const res = await api(token, `/api/v1/contributor/opportunities/${opportunity.id}/applications`, {
          method: 'POST',
          body: { coverNote: `Application submitted from the opportunities catalogue for ${opportunity.title}.` },
        });
        return res.ok ? ok({ recorded: true }) : fail(res.error?.message || 'Unable to submit application.');
      },
    },
    projects: {
      listProjects: async () => {
        const res = await api<{ projects: never[] }>(token, '/api/v1/contributor/projects');
        return res.ok && res.data ? ok(res.data.projects) : fail(res.error?.message || 'Projects unavailable.');
      },
      getProject: async (projectId) => {
        const res = await api<{ project: never | null }>(token, `/api/v1/contributor/projects/${projectId}`);
        return res.ok && res.data ? ok(res.data.project) : fail(res.error?.message || 'Project unavailable.');
      },
      listInvitations: async () => {
        const res = await api<{ invitations: never[] }>(token, '/api/v1/contributor/invitations');
        return res.ok && res.data ? ok(res.data.invitations) : fail(res.error?.message || 'Invitations unavailable.');
      },
      respondInvitation: async (invitationId, action) => {
        const res = await api<{ invitation: never }>(
          token,
          `/api/v1/contributor/invitations/${invitationId}/respond`,
          { method: 'POST', body: { action } },
        );
        return res.ok && res.data ? ok(res.data.invitation) : fail(res.error?.message || 'Unable to respond to invitation.');
      },
      getQualification: async (projectId) => {
        const res = await api<{ qualification: never }>(token, `/api/v1/contributor/projects/${projectId}/qualification`);
        return res.ok && res.data ? ok(res.data.qualification) : fail(res.error?.message || 'Qualification unavailable.');
      },
      getTraining: async (projectId) => {
        const res = await api<{ training: never }>(token, `/api/v1/contributor/projects/${projectId}/training`);
        return res.ok && res.data ? ok(res.data.training) : fail(res.error?.message || 'Training unavailable.');
      },
      completeTrainingStep: async (projectId, stepId) => {
        const res = await api<{ training: never }>(
          token,
          `/api/v1/contributor/projects/${projectId}/training/steps/${stepId}`,
          { method: 'POST' },
        );
        return res.ok && res.data ? ok(res.data.training) : fail(res.error?.message || 'Unable to save training progress.');
      },
      completeTrainingOnboarding: async (projectId) => {
        const res = await api<{ training: never }>(token, `/api/v1/contributor/projects/${projectId}/training/complete`, {
          method: 'POST',
        });
        return res.ok && res.data ? ok(res.data.training) : fail(res.error?.message || 'Unable to complete training.');
      },
      applyToProject: async (projectId) => {
        const res = await api<{ project: never }>(token, `/api/v1/contributor/projects/${projectId}/apply`, {
          method: 'POST',
        });
        return res.ok && res.data ? ok(res.data.project) : fail(res.error?.message || 'Unable to apply to project.');
      },
    },
    tasks: {
      listTasks: async () => {
        const res = await api<{ tasks: never[] }>(token, '/api/v1/contributor/tasks');
        return res.ok && res.data ? ok(res.data.tasks) : fail(res.error?.message || 'Tasks unavailable.');
      },
      getTask: async (taskId) => {
        const res = await api<{ task: never | null }>(token, `/api/v1/contributor/tasks/${taskId}`);
        return res.ok && res.data ? ok(res.data.task) : fail(res.error?.message || 'Task unavailable.');
      },
      acceptTask: async (taskId) => {
        const res = await api<{ assignment: never }>(token, `/api/v1/contributor/tasks/${taskId}/accept`, {
          method: 'POST',
        });
        return res.ok && res.data ? ok(res.data.assignment) : fail(res.error?.message || 'Unable to accept task.');
      },
    },
    submissions: {
      listSubmissions: async () => {
        const res = await api<{ submissions: never[] }>(token, '/api/v1/contributor/submissions');
        return res.ok && res.data ? ok(res.data.submissions) : fail(res.error?.message || 'Submissions unavailable.');
      },
      saveTaskDraft: async (taskId, responsePayload) => {
        const res = await api<{ submission: never }>(token, `/api/v1/contributor/tasks/${taskId}/draft`, {
          method: 'PUT',
          body: { responsePayload },
        });
        return res.ok && res.data ? ok(res.data.submission) : fail(res.error?.message || 'Unable to save draft.');
      },
      submitTask: async (taskId, responsePayload) => {
        const res = await api<{ submission: never }>(token, `/api/v1/contributor/tasks/${taskId}/submit`, {
          method: 'POST',
          body: { responsePayload },
        });
        return res.ok && res.data ? ok(res.data.submission) : fail(res.error?.message || 'Unable to submit task.');
      },
    },
    timeTracking: {
      listSessions: async () => {
        const res = await api<{ sessions: never[] }>(token, '/api/v1/contributor/time-sessions');
        return res.ok && res.data ? ok(res.data.sessions) : fail(res.error?.message || 'Time records unavailable.');
      },
      startSession: async (projectId, taskId) => {
        const res = await api<{ session: never }>(token, '/api/v1/contributor/time-sessions', {
          method: 'POST',
          body: { projectId, taskId },
        });
        return res.ok && res.data ? ok(res.data.session) : fail(res.error?.message || 'Unable to start time record.');
      },
      pauseSession: async (sessionId) => {
        const res = await api<{ session: never }>(token, `/api/v1/contributor/time-sessions/${sessionId}`, {
          method: 'PATCH',
          body: { action: 'pause' },
        });
        return res.ok && res.data ? ok(res.data.session) : fail(res.error?.message || 'Unable to pause time record.');
      },
      resumeSession: async (sessionId) => {
        const res = await api<{ session: never }>(token, `/api/v1/contributor/time-sessions/${sessionId}`, {
          method: 'PATCH',
          body: { action: 'resume' },
        });
        return res.ok && res.data ? ok(res.data.session) : fail(res.error?.message || 'Unable to resume time record.');
      },
      endSession: async (sessionId, submitForApproval = true) => {
        const res = await api<{ session: never }>(token, `/api/v1/contributor/time-sessions/${sessionId}`, {
          method: 'PATCH',
          body: { action: submitForApproval ? 'submit' : 'end' },
        });
        return res.ok && res.data ? ok(res.data.session) : fail(res.error?.message || 'Unable to end time record.');
      },
    },
    earnings: {
      getSummary: async () => {
        const res = await api<{ summary: never }>(token, '/api/v1/contributor/earnings');
        return res.ok && res.data
          ? ok(res.data.summary)
          : {
              ok: true,
              data: {
                currency: 'USD',
                estimated: 0,
                submitted: 0,
                underReview: 0,
                approved: 0,
                payable: 0,
                paid: 0,
                adjustments: 0,
              },
            };
      },
      listLedger: async () => {
        const res = await api<{ ledger: never[] }>(token, '/api/v1/contributor/earnings');
        return res.ok && res.data ? ok(res.data.ledger) : fail(res.error?.message || 'Earnings unavailable.');
      },
    },
    payments: {
      listPayouts: async () => {
        const res = await api<{ payouts: never[] }>(token, '/api/v1/contributor/payouts');
        return res.ok && res.data ? ok(res.data.payouts) : fail(res.error?.message || 'Payouts unavailable.');
      },
      getProviderReadiness: async () => {
        const res = await api<{ providerReadiness: never }>(token, '/api/v1/contributor/payouts');
        if (res.ok && res.data) return res.data.providerReadiness;
        return {
          configured: false,
          supportedCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
          countryNotice: 'International payout onboarding is enabled when you qualify for payable project work.',
        };
      },
    },
    notifications: {
      listNotifications: async () => {
        const res = await api<{ notifications: never[] }>(token, '/api/v1/contributor/notifications');
        return res.ok && res.data ? ok(res.data.notifications) : fail(res.error?.message || 'Notifications unavailable.');
      },
      markAsRead: async (id) => {
        const res = await api<{ notifications: never[] }>(token, `/api/v1/contributor/notifications/${id}/read`, {
          method: 'POST',
        });
        return res.ok && res.data ? ok(res.data.notifications) : fail(res.error?.message || 'Unable to update notification.');
      },
      markAllAsRead: async () => {
        const res = await api<{ notifications: never[] }>(token, '/api/v1/contributor/notifications/read-all', {
          method: 'POST',
        });
        return res.ok && res.data ? ok(res.data.notifications) : fail(res.error?.message || 'Unable to update notifications.');
      },
    },
    support: {
      listTickets: async () => {
        const res = await api<{ tickets: never[] }>(token, '/api/v1/contributor/support');
        return res.ok && res.data ? ok(res.data.tickets) : fail(res.error?.message || 'Support tickets unavailable.');
      },
      createTicket: async (input) => {
        const res = await api<{ ticket: never }>(token, '/api/v1/contributor/support', {
          method: 'POST',
          body: input,
        });
        return res.ok && res.data ? ok(res.data.ticket) : fail(res.error?.message || 'Unable to create support ticket.');
      },
    },
    preferences: {
      getPreferences: async () => {
        const res = await api<{ preferences: never }>(token, '/api/v1/contributor/preferences');
        return res.ok && res.data ? ok(res.data.preferences) : fail(res.error?.message || 'Preferences unavailable.');
      },
      updatePreferences: async (patch) => {
        const res = await api<{ preferences: never }>(token, '/api/v1/contributor/preferences', {
          method: 'PUT',
          body: patch,
        });
        return res.ok && res.data ? ok(res.data.preferences) : fail(res.error?.message || 'Unable to save preferences.');
      },
    },
  };
}

export { emptyProfile };
