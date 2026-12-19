import { ContributorProfile } from '../types/contributorPlatform';
import { ContributorPlatformAdapter, ServiceResult } from './contributorContracts';
import { fetchPublishedOpportunities } from './opportunitiesService';

function ok<T>(data: T): ServiceResult<T> {
  return { ok: true, data };
}

function unconfigured<T>(message: string): ServiceResult<T> {
  return {
    ok: false,
    requiresBackendConnection: true,
    error: { code: 'backend/not-configured', message },
  };
}

/**
 * Unconfigured production boundary adapter:
 * Never invents earnings, tasks, qualifications, or verified credentials.
 */
export function createProductionBoundaryAdapter(uid = '', email = ''): ContributorPlatformAdapter {
  const emptyProfile: ContributorProfile = {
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

  return {
    isPreviewSession: false,
    profile: {
      getProfile: async () => ok(emptyProfile),
      updateProfile: async () =>
        unconfigured('Sign in with an active workspace session to save profile updates.'),
    },
    verification: {
      getIdentityVerification: async () =>
        ok({
          uid,
          providerName: 'Authorized verification partner',
          providerConfigured: false,
          countryCode: null,
          selectedDocumentType: null,
          status: 'not_started',
          providerSessionReference: null,
          lastUpdatedAt: null,
          reviewerMessage:
            'Identity verification opens through a secure partner session when required for your projects.',
        }),
      initiateIdentitySession: async () =>
        unconfigured('Identity verification sessions are not yet enabled for this workspace.'),
      getLinkedInVerification: async () =>
        ok({
          uid,
          profileUrl: '',
          ownershipConfirmed: false,
          reviewConsentAccepted: false,
          status: 'not_submitted',
          submittedAt: null,
          reviewedAt: null,
          reviewerFeedback: null,
        }),
      submitLinkedInVerification: async () =>
        unconfigured('Sign in with an active workspace session to submit LinkedIn profile verification.'),
    },
    assessments: {
      listAssessments: async () => ok([]),
      listAttempts: async () => ok([]),
      listResults: async () => ok([]),
      startAttempt: async () =>
        unconfigured('Assessment sessions require an active account session.'),
      saveAttemptDraft: async () =>
        unconfigured('Draft saving requires an active account session.'),
      submitAttempt: async () =>
        unconfigured('Assessment evaluation requires an active server session.'),
    },
    opportunities: {
      searchContributorOpportunities: fetchPublishedOpportunities,
      getSavedOpportunityIds: async () => [],
      toggleSavedOpportunity: async () => [],
      expressInterest: async () =>
        unconfigured('Submitting interest requires an active contributor session.'),
    },
    projects: {
      listProjects: async () => ok([]),
      getProject: async () => ok(null),
      listInvitations: async () => ok([]),
      getQualification: async () => ok(null),
      getTraining: async () => ok(null),
      completeTrainingStep: async () =>
        unconfigured('Training progress requires an active workspace session.'),
      completeTrainingOnboarding: async () =>
        unconfigured('Project qualification requires an active workspace session.'),
      applyToProject: async () =>
        unconfigured('Project applications require an active contributor session.'),
    },
    tasks: {
      listTasks: async () => ok([]),
      getTask: async () => ok(null),
      acceptTask: async () =>
        unconfigured('Task allocation requires an active contributor session.'),
    },
    submissions: {
      listSubmissions: async () => ok([]),
      saveTaskDraft: async () =>
        unconfigured('Saving task drafts requires an active workspace session.'),
      submitTask: async () =>
        unconfigured('Task submission requires an active workspace session.'),
    },
    timeTracking: {
      listSessions: async () => ok([]),
      startSession: async () =>
        unconfigured('Session recording requires an active project session.'),
      pauseSession: async () =>
        unconfigured('Session recording requires an active project session.'),
      resumeSession: async () =>
        unconfigured('Session recording requires an active project session.'),
      endSession: async () =>
        unconfigured('Session recording requires an active project session.'),
    },
    earnings: {
      getSummary: async () =>
        ok({
          currency: 'USD',
          estimated: 0,
          submitted: 0,
          underReview: 0,
          approved: 0,
          payable: 0,
          paid: 0,
          adjustments: 0,
        }),
      listLedger: async () => ok([]),
    },
    payments: {
      listPayouts: async () => ok([]),
      getProviderReadiness: async () => ({
        configured: false,
        supportedCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
        countryNotice:
          'International payout onboarding is enabled when you qualify for payable project work.',
      }),
    },
    notifications: {
      listNotifications: async () => ok([]),
      markAsRead: async () => ok([]),
      markAllAsRead: async () => ok([]),
    },
    support: {
      listTickets: async () => ok([]),
      createTicket: async () =>
        unconfigured('Support ticket submission requires an active account session.'),
    },
    preferences: {
      getPreferences: async () =>
        ok({
          preferredLanguage: 'English',
          timezone: 'UTC',
          countryCode: '',
          notifications: {
            emailUpdates: true,
            platformAlerts: true,
            assessmentUpdates: true,
            projectUpdates: true,
            paymentUpdates: true,
          },
          privacy: {
            profileMatchingConsent: false,
            dataExportRequestedAt: null,
            accountDeletionRequestedAt: null,
          },
        }),
      updatePreferences: async () =>
        unconfigured('Preference updates require an active account session.'),
    },
  };
}
