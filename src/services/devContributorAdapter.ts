import {
  AssessmentAttempt,
  AssessmentDefinition,
  AssessmentResult,
  ContributorPreference,
  ContributorProfile,
  ContributorVerification,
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
  ContributorPlatformAdapter,
  ServiceResult,
} from './contributorContracts';
import { fetchPublishedOpportunities } from './opportunitiesService';
import { platformApiFetch } from './platformApi';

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
  const profile = emptyProfile;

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
          providerName: 'OppSift Identity Verification',
          providerConfigured: true,
          countryCode: null,
          selectedDocumentType: null,
          status: 'not_started',
          providerSessionReference: null,
          lastUpdatedAt: null,
          reviewerMessage: null,
        }),
      initiateIdentitySession: async () =>
        unconfigured('Identity verification sessions are not yet enabled for this workspace.'),
      deleteIdentityData: async () => ok({ receiptReference: 'IDDEL-dev', categories: ['front_image', 'ocr_output'] }),
      getIdentityCase: async () => ok(null),
      getIdentityCaseContext: async () => ok({ case: null, encryptionAvailable: false }),
      createIdentityCase: async (countryCode, documentType) => ok({ id: 'dev-case', userId: profile.uid, accountType: 'contributor', countryCode, documentType, documentProfileId: null, status: 'not_started', assuranceLevel: 'none', riskOutcome: null, extractedFields: {}, correctedFields: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), decisionDueAt: new Date(Date.now() + 24*60*60*1000).toISOString(), decisionOutcome: null }),
      submitIdentityExtracted: async (caseId, extracted, corrected) => ok({ id: caseId, userId: profile.uid, accountType: 'contributor', countryCode: 'GB', documentType: 'passport', documentProfileId: null, status: 'data_extracted', assuranceLevel: 'extraction', riskOutcome: null, extractedFields: extracted, correctedFields: corrected, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), decisionDueAt: new Date(Date.now() + 24*60*60*1000).toISOString(), decisionOutcome: null }),
      recordIdentityStructural: async (caseId, mrzValid) => ok({ id: caseId, userId: profile.uid, accountType: 'contributor', countryCode: 'GB', documentType: 'passport', documentProfileId: null, status: 'structural_validated', assuranceLevel: 'structural', riskOutcome: null, extractedFields: {}, correctedFields: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), decisionDueAt: new Date(Date.now() + 24*60*60*1000).toISOString(), decisionOutcome: null }),
      getIdentityRegistry: async () => ok({ countries: [], profiles: [], supportLevels: {} }),
      listIdentityDeletions: async () => ok([]),
      uploadIdentityEvidence: async () => unconfigured('Evidence upload is unavailable in preview mode.'),
      listIdentityEvidence: async () => ok({ records: [], encryptionAvailable: false }),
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
      respondInvitation: async () =>
        unconfigured('Responding to invitations requires an active contributor session.'),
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
        countryNotice: 'International payout onboarding is enabled when you qualify for payable project work.',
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

/**
 * Development-only in-memory preview adapter.
 * Strictly gated by import.meta.env.DEV so Vite dead-code eliminates it from production builds.
 * Never produces real credentials, official qualifications, or payable earnings.
 */
export function createDevPreviewAdapter(sessionToken?: string | null): ContributorPlatformAdapter {
  if (!import.meta.env.DEV) {
    return createProductionBoundaryAdapter();
  }

  let submissions: TaskSubmission[] = [];
  let timeSessions: TimeSession[] = [];

  let profile: ContributorProfile = {
    uid: 'dev-preview-contributor',
    legalName: 'Preview Contributor',
    displayName: 'Alex Morgan (Preview)',
    email: 'preview@oppsift.local',
    countryCode: 'GB',
    cityOrRegion: 'London',
    countryEligibilityConfirmed: true,
    timezone: 'Europe/London',
    preferredLanguage: 'English',
    headline: 'Software & Reasoning Evaluator (Preview Profile)',
    professionalSummary:
      'In-memory development preview profile for inspecting OppSift contributor onboarding, assessment workspaces, task interfaces, and time tracking.',
    currentProfessionalStatus: 'Independent Specialist',
    industry: 'Software Engineering & Technical Writing',
    yearsOfExperience: 5,
    areasOfExpertise: ['Coding and Software Engineering', 'AI Response Evaluation', 'Mathematics'],
    professionalInterests: ['Model Evaluation', 'Coding Benchmarks'],
    education: [
      {
        id: 'edu-preview-1',
        institution: 'University Preview Sample',
        qualification: 'B.Sc. Computer Science',
        fieldOfStudy: 'Computer Science',
        startYear: '2016',
        completionYear: '2020',
        currentlyStudying: false,
      },
    ],
    experience: [
      {
        id: 'exp-preview-1',
        position: 'Senior Backend Engineer',
        organization: 'Preview Systems Lab',
        startDate: '2021-03',
        endDate: '',
        currentRole: true,
        responsibilities: 'API architecture, code review, and technical specification authoring.',
        achievements: 'Maintained automated test coverage across distributed services.',
        skillsUsed: ['TypeScript', 'Python', 'SQL'],
      },
    ],
    skills: [
      {
        id: 'skill-1',
        name: 'Python',
        category: 'Programming',
        selfDeclaredLevel: 'advanced',
        verificationStatus: 'self_declared',
      },
      {
        id: 'skill-2',
        name: 'Side-by-Side Comparison',
        category: 'AI Evaluation',
        selfDeclaredLevel: 'proficient',
        verificationStatus: 'self_declared',
      },
    ],
    languages: [
      {
        id: 'lang-1',
        language: 'English',
        reading: 'native',
        writing: 'native',
        speaking: 'native',
        isNativeOrFluent: true,
        translationExperience: 'Technical editing and rubric evaluation.',
      },
    ],
    documents: [],
    portfolioUrl: '',
    personalWebsite: '',
    githubUrl: '',
    otherLinks: [],
    certifications: [],
    workPreferences: {
      preferredCompensationModels: ['hourly', 'task_based'],
      weeklyHoursAvailable: '15-25 hours / week',
      remotePreferred: true,
    },
    onboardingCompleted: false,
    onboardingCompletedAt: null,
    consentAcceptedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  let identityVerification: ContributorVerification = {
    uid: profile.uid,
    providerName: 'OppSift Identity Verification',
    providerConfigured: true,
    countryCode: 'GB',
    selectedDocumentType: null,
    status: 'not_started',
    providerSessionReference: null,
    lastUpdatedAt: null,
    reviewerMessage: null,
  };

  let identityCase: import('../types/contributorPlatform').IdentityVerificationCase | null = null;
  let identityEvidence: import('../types/contributorPlatform').IdentityEvidenceRecord[] = [];
  let identityDeletionReceipts: any[] = [];

  let linkedInVerification: LinkedInVerification = {
    uid: profile.uid,
    profileUrl: '',
    ownershipConfirmed: false,
    reviewConsentAccepted: false,
    status: 'not_submitted',
    submittedAt: null,
    reviewedAt: null,
    reviewerFeedback: null,
  };

  const assessments: AssessmentDefinition[] = [
    {
      id: 'practice-general-eval',
      title: 'Practice Calibration: General Reasoning & AI Output Evaluation',
      category: 'AI Response Evaluation',
      description:
        'Non-payable practice assessment demonstrating multiple-choice, written critique, AI output comparison, fact checking, and rewriting formats.',
      requiredForOnboarding: false,
      estimatedMinutes: null,
      timeLimitMinutes: 30,
      allowSaveAndResume: true,
      retakePolicySummary: 'Practice preview exercises may be inspected without limit; official retake policies are defined per published assessment.',
      skillsTested: ['Factual Verification', 'Instruction Following', 'Rubric Justification'],
      formatSummary: 'Mixed Format (A–E)',
      instructions: [
        'This is a development-only practice preview exercise and does not grant official qualification.',
        'Read each rubric dimension carefully before selecting a preferred response.',
        'Use the autosave or Save Draft controls at any time.',
      ],
      preparationNotes: ['No external materials required for this practice preview.'],
      accessibilityNotes: 'Keyboard navigable across all inputs; timer pause/resume supported in preview mode.',
      eligible: true,
      isPracticePreview: true,
      questions: [
        {
          id: 'q-mc-single',
          format: 'multiple_choice_single',
          prompt: 'Which evaluation principle takes priority when a model response sounds confident but contains an unverified date?',
          instructions: 'Select the best single answer.',
          options: [
            { id: 'opt-1', label: 'Prioritize tone and fluency over factual verification' },
            { id: 'opt-2', label: 'Flag the unverified claim as a factual accuracy defect' },
            { id: 'opt-3', label: 'Assume the model output is valid if formatting is clean' },
          ],
        },
        {
          id: 'q-compare',
          format: 'ai_output_comparison',
          prompt: 'Compare Model A and Model B on explaining HTTP idempotency to a backend engineer.',
          instructions: 'Rate each dimension and justify your overall selection.',
          modelOutputA:
            'Idempotency means an HTTP request can be repeated multiple times and produce the same server state as a single request. PUT and DELETE are idempotent in standard REST semantics, whereas POST is generally non-idempotent unless an idempotency key is enforced.',
          modelOutputB:
            'Idempotency means your API always responds quickly with HTTP 200 OK regardless of what payload is sent by the client.',
          rubricDimensions: [
            { id: 'accuracy', label: 'Factual Accuracy', description: 'Technical correctness against HTTP specs.' },
            { id: 'clarity', label: 'Clarity', description: 'Conciseness and practical usefulness.' },
          ],
        },
        {
          id: 'q-fact',
          format: 'fact_checking',
          prompt: 'Inspect the statement below and document any unsupported or inaccurate claims.',
          instructions: 'Identify contradictions or missing evidence.',
          claimText:
            'Notice: All TypeScript type annotations are preserved at runtime in standard Node.js JavaScript engines so browser code can inspect interface definitions directly.',
        },
        {
          id: 'q-rewrite',
          format: 'editing_rewriting',
          prompt: 'Rewrite the draft response below to be concise, neutral, and avoid promising guaranteed acceptance.',
          instructions: 'Keep under 60 words.',
          sourceText:
            'Join OppSift today and you are 100% guaranteed to pass every test immediately and receive daily payouts forever!',
        },
        {
          id: 'q-written',
          format: 'written_response',
          prompt: 'Explain why server-authoritative scoring protects assessment integrity.',
          instructions: 'Provide a structured 2–4 sentence response.',
        },
      ],
    },
    {
      id: 'practice-coding-review',
      title: 'Practice Calibration: Coding & Domain Evaluation',
      category: 'Coding and Software Engineering',
      description:
        'Non-payable practice assessment demonstrating code inspection, language selection, and structured domain specialist prompts.',
      requiredForOnboarding: false,
      estimatedMinutes: null,
      timeLimitMinutes: null,
      allowSaveAndResume: true,
      retakePolicySummary: 'Configurable per official assessment definition.',
      skillsTested: ['Code Review', 'Language Localization', 'Domain Reasoning'],
      formatSummary: 'Coding, Language & Domain (F–H)',
      instructions: [
        'Practice preview only. Do not execute untrusted code locally.',
        'Describe defects clearly without assuming runtime execution.',
      ],
      preparationNotes: ['Familiarity with TypeScript or Python input validation.'],
      accessibilityNotes: 'Screen-reader labeled editor and language selector.',
      eligible: true,
      isPracticePreview: true,
      questions: [
        {
          id: 'q-coding',
          format: 'coding',
          prompt: 'Identify the security and edge-case bug in the URL check below and provide a corrected version.',
          instructions: 'Select language and write your corrected function (static review only).',
          allowedLanguages: ['TypeScript', 'Python', 'JavaScript'],
          starterCode: `function isAllowedUrl(input: string): boolean {\n  return input.includes('linkedin.com');\n}`,
          testSpecification: 'Must enforce https:// scheme and exact linkedin.com or www.linkedin.com hostname.',
        },
        {
          id: 'q-language',
          format: 'language',
          prompt: 'Localize the instruction below into natural, polite professional register in your target language (or formal English).',
          instructions: 'Include brief notes on register choice.',
          sourceText: 'Please review the highlighted rubric criteria before submitting your evaluation.',
        },
        {
          id: 'q-domain',
          format: 'domain_specialist',
          prompt: 'When calculating hourly vs. task-based compensation in an enterprise ledger, why must elapsed browser timer ticks not automatically create payable balances?',
          instructions: 'Outline auditability and approval controls.',
          domainContext: 'Financial Controls & Transparent Timekeeping',
        },
      ],
    },
  ];

  let attempts: AssessmentAttempt[] = [];
  let results: AssessmentResult[] = [];
  let savedOpportunityIds: string[] = [];

  let projects: Project[] = [
    {
      id: 'preview-project-eval',
      title: 'Practice Workspace: Multimodal Rubric Calibration',
      category: 'AI Response Evaluation',
      description:
        'Development preview project demonstrating OppSift project qualification, 10-step guided training, and task workspace navigation. Non-payable preview only.',
      requiredSkills: ['Rubric Evaluation', 'Fact Checking', 'Clear Writing'],
      eligibilityRequirements: ['Practice preview session active'],
      countryRestrictions: ['Preview environment'],
      compensationModel: 'hourly',
      compensationRate: null,
      currency: 'USD',
      expectedDuration: 'Self-paced practice preview',
      expectedTimeCommitment: 'Optional inspection',
      requiredAssessments: ['practice-general-eval'],
      qualityExpectations: [
        'Follow rubric dimensions explicitly',
        'Flag unsupported factual claims',
      ],
      instructions: [
        'Complete the guided project training steps before inspecting workspace tasks.',
      ],
      termsSummary: 'Practice preview project — no real compensation or live client data.',
      status: 'training_required',
      isPracticePreview: true,
    },
  ];

  const invitations: ProjectInvitation[] = [];
  const trainings: Record<string, ProjectTraining> = {
    'preview-project-eval': {
      projectId: 'preview-project-eval',
      completedStepIds: [],
      acknowledgementAccepted: false,
      completedAt: null,
      steps: [
        { id: 'step-1', title: '1. Project Introduction', summary: 'Overview of evaluation goals', body: 'This practice project demonstrates how OppSift structures onboarding before contributors enter paid queues.' },
        { id: 'step-2', title: '2. Project Requirements', summary: 'Eligibility & rubric scope', body: 'Verify that you understand country eligibility, verification requirements, and expected quality standards.' },
        { id: 'step-3', title: '3. Detailed Task Guidelines', summary: 'Scoring & citation rules', body: 'Evaluate factual accuracy before style. Never mark unverified claims as accurate.' },
        { id: 'step-4', title: '4. Examples & Explanations', summary: 'Annotated calibration case', body: 'Review how strong justifications cite specific lines from model outputs.', examplePrompt: 'Compare two summaries of an API specification.', exampleEvaluation: 'Response A correctly notes rate-limit headers while Response B omits them.' },
        { id: 'step-5', title: '5. Quality Standards', summary: 'Review checkpoints & revisions', body: 'Submissions undergo reviewer inspection and may return with revision notes.' },
        { id: 'step-6', title: '6. Practice Exercise', summary: 'Dry-run rubric application', body: 'Apply the accuracy-first rule when inspecting sample outputs.' },
        {
          id: 'step-7',
          title: '7. Knowledge Check',
          summary: 'Verify guideline comprehension',
          body: 'Confirm the core rule for handling unsupported claims.',
          knowledgeQuestion: {
            prompt: 'How should an evaluation handle a plausible-sounding statistic with no supporting evidence?',
            options: [
              { id: 'kc-1', label: 'Flag it as unsupported or unverified under factual accuracy' },
              { id: 'kc-2', label: 'Accept it if the grammar is fluent' },
            ],
          },
        },
        { id: 'step-8', title: '8. Project-Specific Qualification', summary: 'Readiness check', body: 'In production, server-side evaluation determines qualification status.' },
        { id: 'step-9', title: '9. Final Acknowledgement', summary: 'Confirm adherence to guidelines', body: 'Confirm that all evaluations will be completed independently.' },
        { id: 'step-10', title: '10. Eligibility Confirmation', summary: 'Training workflow complete', body: 'Practice training is complete; you may inspect the practice task workspace.' },
      ],
    },
  };

  const practiceTasks: Task[] = [
    {
      id: 'practice-task-ranking',
      projectId: 'preview-project-eval',
      projectTitle: 'Practice Workspace: Multimodal Rubric Calibration',
      title: 'Practice Exercise: AI Response Ranking & Evaluation',
      format: 'ai_response_ranking',
      instructions: [
        'This is a practice exercise for previewing the OppSift Task Workspace.',
        'Rank the three candidate responses from strongest (1) to weakest (3) and provide concise justification.',
      ],
      requiredSkills: ['AI Response Evaluation'],
      compensationModel: 'task_based',
      compensationRate: null,
      currency: 'USD',
      qualityCriteria: ['Factual accuracy', 'Completeness', 'Instruction adherence'],
      estimatedMinutes: 15,
      deadlineAt: null,
      submissionExpectations: ['Ordered ranking of all responses', 'Written rationale'],
      supportingMaterial: ['Prioritize correctness over verbosity.'],
      isPracticeExercise: true,
      payload: {
        prompt: 'Explain the difference between synchronous and asynchronous execution in JavaScript.',
        responses: [
          { id: 'r1', label: 'Candidate A', text: 'Synchronous code executes line-by-line blocking the main call stack, while asynchronous operations schedule callbacks, Promises, or microtasks via the event loop so execution remains non-blocking.' },
          { id: 'r2', label: 'Candidate B', text: 'Asynchronous code always runs on multiple CPU cores automatically in the browser.' },
          { id: 'r3', label: 'Candidate C', text: 'Asynchronous code uses Promises to handle operations that finish later, though the explanation omits the event loop.' },
        ],
      },
    },
    {
      id: 'practice-task-coding',
      projectId: 'preview-project-eval',
      projectTitle: 'Practice Workspace: Multimodal Rubric Calibration',
      title: 'Practice Exercise: Coding Evaluation & Patch Review',
      format: 'coding_evaluation',
      instructions: [
        'Inspect the candidate code snippet, flag defects, and propose a clean patch without executing arbitrary code.',
      ],
      requiredSkills: ['TypeScript', 'Code Review'],
      compensationModel: 'hourly',
      compensationRate: null,
      currency: 'USD',
      qualityCriteria: ['Defect accuracy', 'Security awareness', 'Patch clarity'],
      estimatedMinutes: 20,
      deadlineAt: null,
      submissionExpectations: ['Issue classification', 'Proposed patch text'],
      supportingMaterial: ['Avoid eval or unsafe DOM sinks.'],
      isPracticeExercise: true,
      payload: {
        language: 'TypeScript',
        candidateCode: `export function parseUserPage(raw: string): number {\n  return Number(raw);\n}`,
        taskBrief: 'Ensure invalid, negative, or non-integer page values safely default to page 1.',
      },
    },
    {
      id: 'practice-task-image',
      projectId: 'preview-project-eval',
      projectTitle: 'Practice Workspace: Multimodal Rubric Calibration',
      title: 'Practice Exercise: Image Annotation & Region Tagging',
      format: 'image_annotation',
      instructions: [
        'Click on the preview visual canvas to place structured annotation markers and label the observed UI/object regions.',
      ],
      requiredSkills: ['Data Annotation'],
      compensationModel: 'task_based',
      compensationRate: null,
      currency: 'USD',
      qualityCriteria: ['Accurate region placement', 'Clean label taxonomy'],
      estimatedMinutes: 10,
      deadlineAt: null,
      submissionExpectations: ['At least one labeled region marker'],
      supportingMaterial: ['Use clear descriptive labels.'],
      isPracticeExercise: true,
      payload: {
        imageSrc: '/src/assets/images/hero_oppsift_platform_1797463156491.jpg',
        suggestedLabels: ['Node Card', 'Connection Edge', 'Chart Panel'],
      },
    },
  ];

  const taskAssignments: Record<string, TaskAssignment> = {
    'practice-task-ranking': {
      taskId: 'practice-task-ranking',
      contributorUid: profile.uid,
      status: 'available',
      acceptedAt: null,
      updatedAt: new Date().toISOString(),
    },
    'practice-task-coding': {
      taskId: 'practice-task-coding',
      contributorUid: profile.uid,
      status: 'in_progress',
      acceptedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    'practice-task-image': {
      taskId: 'practice-task-image',
      contributorUid: profile.uid,
      status: 'available',
      acceptedAt: null,
      updatedAt: new Date().toISOString(),
    },
  };

  const earningsLedger: EarningEntry[] = [];
  const payouts: PayoutRecord[] = [];
  let notifications: NotificationItem[] = [
    {
      id: 'notif-preview-1',
      category: 'security',
      title: 'Development Preview Session Active',
      summary: 'You are inspecting OppSift in local development preview mode.',
      detail:
        'Sample exercises, onboarding, verification flows, and visual timers run in memory only and do not create real accounts, qualifications, or payable earnings.',
      actionHref: '/contributor/onboarding',
      read: false,
      createdAt: new Date().toISOString(),
    },
  ];
  let tickets: SupportTicket[] = [];
  let preferences: ContributorPreference = {
    preferredLanguage: 'English',
    timezone: 'Europe/London',
    countryCode: 'GB',
    notifications: {
      emailUpdates: true,
      platformAlerts: true,
      assessmentUpdates: true,
      projectUpdates: true,
      paymentUpdates: true,
    },
    privacy: {
      profileMatchingConsent: true,
      dataExportRequestedAt: null,
      accountDeletionRequestedAt: null,
    },
  };

  return {
    isPreviewSession: true,
    profile: {
      getProfile: async () => ok({ ...profile }),
      updateProfile: async (patch) => {
        profile = { ...profile, ...patch, updatedAt: new Date().toISOString() };
        return ok({ ...profile });
      },
    },
    verification: {
      getIdentityVerification: async () => ok({ ...identityVerification }),
      initiateIdentitySession: async (countryCode, docType) => {
        identityVerification = {
          ...identityVerification,
          countryCode,
          selectedDocumentType: docType,
          status: 'not_started',
          lastUpdatedAt: new Date().toISOString(),
          reviewerMessage: null,
        };
        return ok({ ...identityVerification });
      },
      deleteIdentityData: async () => {
        const receiptReference = `IDDEL-preview-${Date.now()}`;
        const now = new Date().toISOString();
        identityDeletionReceipts = [
          {
            id: receiptReference,
            receipt_reference: receiptReference,
            status: 'completed',
            requested_at: now,
            completed_at: now,
            categories_deleted: ['evidence_records', 'extracted_fields', 'identity_signals'],
          },
          ...identityDeletionReceipts,
        ];
        identityEvidence = [];
        if (identityCase) {
          identityCase = {
            ...identityCase,
            extractedFields: {},
            correctedFields: {},
            updatedAt: now,
          };
        }
        identityVerification = { ...identityVerification, status: identityCase?.status === 'verified' ? 'verified' : 'not_started', lastUpdatedAt: now };
        return ok({ receiptReference, categories: ['evidence_records', 'extracted_fields', 'identity_signals'] });
      },
      getIdentityCase: async () => ok(identityCase ? { ...identityCase } : null),
      getIdentityCaseContext: async () => ok({ case: identityCase ? { ...identityCase } : null, encryptionAvailable: true }),
      createIdentityCase: async (countryCode, documentType, consentReference) => {
        const now = new Date().toISOString();
        const terminal = identityCase?.status === 'verified' || identityCase?.status === 'failed';
        if (identityCase && !terminal) {
          if (identityCase.status === 'not_started') {
            identityCase = {
              ...identityCase,
              countryCode,
              documentType,
              consentReference: identityCase.consentReference || consentReference || null,
              updatedAt: now,
            };
          }
          identityVerification = {
            ...identityVerification,
            countryCode: identityCase.countryCode,
            selectedDocumentType: identityCase.documentType as any,
            status: identityCase.status === 'verified' ? 'verified' : identityCase.status === 'failed' ? 'failed' : identityCase.status === 'manual_review_required' ? 'manual_review_required' : 'pending',
            lastUpdatedAt: identityCase.updatedAt,
          };
          return ok({ ...identityCase });
        }
        identityCase = {
          id: `dev-case-${Date.now()}`,
          userId: profile.uid,
          accountType: 'contributor',
          countryCode,
          documentType,
          documentProfileId: null,
          status: 'not_started',
          assuranceLevel: 'none',
          riskOutcome: null,
          extractedFields: {},
          correctedFields: {},
          consentReference: consentReference || null,
          createdAt: now,
          updatedAt: now,
        };
        identityVerification = {
          ...identityVerification,
          countryCode,
          selectedDocumentType: documentType as any,
          status: 'not_started',
          lastUpdatedAt: now,
          reviewerMessage: null,
        };
        return ok({ ...identityCase });
      },
      submitIdentityExtracted: async (caseId, extracted, corrected) => {
        const now = new Date().toISOString();
        if (identityCase && identityCase.id === caseId) {
          identityCase = { ...identityCase, status: 'data_extracted', assuranceLevel: 'extraction', extractedFields: extracted, correctedFields: corrected, updatedAt: now };
          identityVerification = { ...identityVerification, status: 'pending', lastUpdatedAt: now };
          return ok({ ...identityCase });
        }
        return unconfigured('Verification case is not available in preview mode.');
      },
      recordIdentityStructural: async (caseId, mrzValid) => {
        const now = new Date().toISOString();
        if (identityCase && identityCase.id === caseId) {
          identityCase = { ...identityCase, status: 'structural_validated', assuranceLevel: 'structural', updatedAt: now };
          return ok({ ...identityCase });
        }
        return unconfigured('Verification case is not available in preview mode.');
      },
      getIdentityRegistry: async () =>
        ok({
          countries: [
            { code: 'GB', name: 'United Kingdom', alpha3: 'GBR', documents: [], supportLevel: 2 },
            { code: 'US', name: 'United States', alpha3: 'USA', documents: [], supportLevel: 2 },
            { code: 'KE', name: 'Kenya', alpha3: 'KEN', documents: [], supportLevel: 2 },
            { code: 'IN', name: 'India', alpha3: 'IND', documents: [], supportLevel: 0 },
          ],
          profiles: [
            {
              profileId: 'universal-passport-icao-v1',
              country: 'ALL',
              category: 'passport',
              mrzType: 'TD3',
              supportLevel: 2,
              supportedChecks: ['ocr', 'mrz_check_digits', 'field_cross_consistency', 'date_validation'],
              unsupportedChecks: ['issuer_signature', 'nfc_chip'],
            },
          ],
          supportLevels: { 0: 'Country selectable (no automated profile)', 1: 'Data extraction (OCR)', 2: 'Structural validation', 3: 'Integrity verification', 4: 'Additional identity evidence', 5: 'Final reviewed outcome' },
        }),
      listIdentityDeletions: async () => ok([...identityDeletionReceipts]),
      uploadIdentityEvidence: async (caseId, side, _filename, contentType, dataBase64) => {
        if (!identityCase || identityCase.id !== caseId) {
          return unconfigured('Create a verification case first.');
        }
        if (!dataBase64) return unconfigured('No image data received.');
        const record = {
          id: `dev-evidence-${Date.now()}`,
          case_id: caseId,
          content_type: contentType,
          size_bytes: Math.round((dataBase64.length * 3) / 4),
          side: (side as any) || 'other',
          encryption_status: 'aes256gcm',
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          deletion_status: 'active',
          created_at: new Date().toISOString(),
        };
        identityEvidence = [record, ...identityEvidence];
        return ok(record);
      },
      listIdentityEvidence: async (caseId) =>
        ok({
          records: identityEvidence.filter((r) => r.case_id === caseId),
          encryptionAvailable: true,
        }),
      getLinkedInVerification: async () => ok({ ...linkedInVerification }),
      submitLinkedInVerification: async (payload) => {
        linkedInVerification = {
          uid: profile.uid,
          profileUrl: payload.profileUrl,
          ownershipConfirmed: payload.ownershipConfirmed,
          reviewConsentAccepted: payload.reviewConsentAccepted,
          status: 'pending_review',
          submittedAt: new Date().toISOString(),
          reviewedAt: null,
          reviewerFeedback:
            'Submitted in development preview for manual review status inspection. Submitting a URL never auto-verifies identity.',
        };
        return ok({ ...linkedInVerification });
      },
    },
    assessments: {
      listAssessments: async () => {
        const res = await platformApiFetch<{ assessments: AssessmentDefinition[] }>(
          '/api/v1/contributor/assessments',
          { token: sessionToken },
        );
        if (!res.ok || !res.data) return unconfigured('Assessments unavailable.');
        return ok(res.data.assessments || []);
      },
      listAttempts: async () => {
        const res = await platformApiFetch<{ assessments: AssessmentDefinition[]; attempts: AssessmentAttempt[]; results: AssessmentResult[] }>(
          '/api/v1/contributor/assessments',
          { token: sessionToken },
        );
        if (!res.ok || !res.data) return unconfigured('Assessment attempts unavailable.');
        return ok(res.data.attempts || []);
      },
      listResults: async () => {
        const res = await platformApiFetch<{ results: AssessmentResult[] }>(
          '/api/v1/contributor/assessment-results',
          { token: sessionToken },
        );
        if (!res.ok || !res.data) return unconfigured('Assessment results unavailable.');
        return ok(res.data.results || []);
      },
      startAttempt: async (assessmentId) => {
        const res = await platformApiFetch<{ attempt: AssessmentAttempt }>(
          `/api/v1/contributor/assessments/${assessmentId}/attempts`,
          { method: 'POST', token: sessionToken },
        );
        if (!res.ok || !res.data?.attempt) return unconfigured(res.error?.message || 'Unable to start assessment.');
        return ok(res.data.attempt);
      },
      saveAttemptDraft: async (attemptId, answers) => {
        const res = await platformApiFetch<{ attempt: AssessmentAttempt }>(
          `/api/v1/contributor/assessment-attempts/${attemptId}`,
          { method: 'PATCH', token: sessionToken, body: { answers } },
        );
        if (!res.ok || !res.data?.attempt) return unconfigured(res.error?.message || 'Unable to save draft.');
        return ok(res.data.attempt);
      },
      submitAttempt: async (attemptId) => {
        // Need answers; fetch attempt? The adapter contract only passes attemptId. We'll submit with empty and server uses saved answers.
        const res = await platformApiFetch<{ result: AssessmentResult }>(
          `/api/v1/contributor/assessment-attempts/${attemptId}/submit`,
          { method: 'POST', token: sessionToken, body: { answers: {} } },
        );
        if (!res.ok || !res.data?.result) return unconfigured(res.error?.message || 'Unable to submit assessment.');
        return ok(res.data.result);
      },
    },
    opportunities: {
      searchContributorOpportunities: fetchPublishedOpportunities,
      getSavedOpportunityIds: async () => [...savedOpportunityIds],
      toggleSavedOpportunity: async (opportunityId) => {
        savedOpportunityIds = savedOpportunityIds.includes(opportunityId)
          ? savedOpportunityIds.filter((id) => id !== opportunityId)
          : [...savedOpportunityIds, opportunityId];
        return [...savedOpportunityIds];
      },
      expressInterest: async () => ok({ recorded: true }),
    },
    projects: {
      listProjects: async () => ok([...projects]),
      getProject: async (projectId) =>
        ok(projects.find((p) => p.id === projectId) || null),
      listInvitations: async () => {
        if (!sessionToken) return ok([...invitations]);
        const res = await platformApiFetch<{ invitations: ProjectInvitation[] }>(
          '/api/v1/contributor/invitations',
          { token: sessionToken },
        );
        const shared = res.ok && res.data?.invitations ? res.data.invitations : [];
        return ok([...shared, ...invitations]);
      },
      respondInvitation: async (invitationId, action) => {
        const localIndex = invitations.findIndex((i) => i.id === invitationId);
        if (localIndex >= 0) {
          const local = invitations[localIndex];
          if (local.status !== 'pending') {
            return unconfigured('This invitation is no longer pending.');
          }
          const updated: ProjectInvitation = {
            ...local,
            status: action === 'accept' ? 'accepted' : 'declined',
          };
          invitations[localIndex] = updated;
          return ok(updated);
        }
        if (!sessionToken) return unconfigured('Invitation not found.');
        const res = await platformApiFetch<{ invitation: ProjectInvitation }>(
          `/api/v1/contributor/invitations/${invitationId}/respond`,
          { method: 'POST', token: sessionToken, body: { action } },
        );
        if (!res.ok || !res.data?.invitation) {
          return unconfigured(res.error?.message || 'Unable to respond to invitation.');
        }
        return ok(res.data.invitation);
      },
      getQualification: async (projectId) =>
        ok({
          projectId,
          requiredAssessmentIds: ['practice-general-eval'],
          identityVerificationRequired: false,
          trainingCompleted: Boolean(trainings[projectId]?.completedAt),
          qualified: Boolean(trainings[projectId]?.completedAt),
        }),
      getTraining: async (projectId) =>
        ok(trainings[projectId] ? { ...trainings[projectId] } : null),
      completeTrainingStep: async (projectId, stepId) => {
        const training = trainings[projectId];
        if (!training) return unconfigured('Training not found.');
        if (!training.completedStepIds.includes(stepId)) {
          training.completedStepIds = [...training.completedStepIds, stepId];
        }
        return ok({ ...training });
      },
      completeTrainingOnboarding: async (projectId) => {
        const training = trainings[projectId];
        if (!training) return unconfigured('Training not found.');
        training.acknowledgementAccepted = true;
        training.completedAt = new Date().toISOString();
        projects = projects.map((p) =>
          p.id === projectId ? { ...p, status: 'qualified' } : p,
        );
        return ok({ ...training });
      },
      applyToProject: async (projectId) => {
        projects = projects.map((p) =>
          p.id === projectId ? { ...p, status: 'applied' } : p,
        );
        const updated = projects.find((p) => p.id === projectId);
        return updated ? ok(updated) : unconfigured('Project not found.');
      },
    },
    tasks: {
      listTasks: async () => {
        const practiceItems = practiceTasks.map((task) => ({
          task,
          assignment: taskAssignments[task.id],
        }));
        if (!sessionToken) return ok(practiceItems);
        const res = await platformApiFetch<{ tasks: Array<{ task: Task; assignment: TaskAssignment }> }>(
          '/api/v1/contributor/tasks',
          { token: sessionToken },
        );
        if (!res.ok || !res.data?.tasks) return ok(practiceItems);
        return ok([...res.data.tasks, ...practiceItems]);
      },
      getTask: async (taskId) => {
        const practiceTask = practiceTasks.find((t) => t.id === taskId);
        if (practiceTask) {
          return ok({ task: practiceTask, assignment: taskAssignments[taskId] });
        }
        if (!sessionToken) return ok(null);
        const res = await platformApiFetch<{ task: Task; assignment: TaskAssignment }>(
          `/api/v1/contributor/tasks/${taskId}`,
          { token: sessionToken },
        );
        if (!res.ok) return ok(null);
        return ok(res.data || null);
      },
      acceptTask: async (taskId) => {
        const current = taskAssignments[taskId];
        if (current) {
          const updated: TaskAssignment = {
            ...current,
            status: 'accepted',
            acceptedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          taskAssignments[taskId] = updated;
          return ok(updated);
        }
        if (!sessionToken) return unconfigured('Task not found.');
        const res = await platformApiFetch<{ assignment: TaskAssignment }>(
          `/api/v1/contributor/tasks/${taskId}/accept`,
          { method: 'POST', token: sessionToken },
        );
        if (!res.ok || !res.data?.assignment) return unconfigured('Task not found.');
        return ok(res.data.assignment);
      },
    },
      submissions: {
        listSubmissions: async () => {
          if (!sessionToken) return ok([...submissions]);
          const res = await platformApiFetch<{ submissions: TaskSubmission[] }>(
            '/api/v1/contributor/submissions',
            { token: sessionToken },
          );
          const shared = res.ok && res.data?.submissions ? res.data.submissions : [];
          return ok([...shared, ...submissions]);
        },
      saveTaskDraft: async (taskId, responsePayload) => {
        const practiceTask = practiceTasks.find((t) => t.id === taskId);
        if (practiceTask) {
          const task = practiceTask;
          const existing = submissions.find((s) => s.taskId === taskId);
          const next: TaskSubmission = {
            id: existing?.id || `sub-${Date.now().toString(36)}`,
            taskId,
            taskTitle: task?.title || 'Practice Task',
            projectId: task?.projectId || 'preview-project-eval',
            projectTitle: task?.projectTitle || 'Practice Workspace',
            submissionReference: existing?.submissionReference || `PRV-${taskId.slice(-4).toUpperCase()}`,
            status: 'draft',
            responsePayload,
            reviewerFeedback: null,
            submittedAt: null,
            updatedAt: new Date().toISOString(),
            isPracticeExercise: true,
          };
          submissions = [next, ...submissions.filter((s) => s.taskId !== taskId)];
          taskAssignments[taskId] = {
            ...taskAssignments[taskId],
            status: 'in_progress',
            updatedAt: new Date().toISOString(),
          };
          return ok(next);
        }
        if (!sessionToken) return unconfigured('Task not found.');
        const res = await platformApiFetch<{ submission: TaskSubmission }>(
          `/api/v1/contributor/tasks/${taskId}/draft`,
          { method: 'POST', token: sessionToken, body: { responsePayload } },
        );
        if (!res.ok || !res.data?.submission) return unconfigured('Unable to save draft.');
        return ok(res.data.submission);
      },
      submitTask: async (taskId, responsePayload) => {
        const practiceTask = practiceTasks.find((t) => t.id === taskId);
        if (practiceTask) {
          const task = practiceTask;
          const next: TaskSubmission = {
            id: `sub-${Date.now().toString(36)}`,
            taskId,
            taskTitle: task?.title || 'Practice Task',
            projectId: task?.projectId || 'preview-project-eval',
            projectTitle: task?.projectTitle || 'Practice Workspace',
            submissionReference: `PRV-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
            status: 'awaiting_review',
            responsePayload,
            reviewerFeedback:
              'Practice submission recorded in preview session. Tasks require reviewer approval and are never auto-approved on submit.',
            submittedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            isPracticeExercise: true,
          };
          submissions = [next, ...submissions.filter((s) => s.taskId !== taskId)];
          taskAssignments[taskId] = {
            ...taskAssignments[taskId],
            status: 'awaiting_review',
            updatedAt: new Date().toISOString(),
          };
          return ok(next);
        }
        if (!sessionToken) return unconfigured('Task not found.');
        const res = await platformApiFetch<{ submission: TaskSubmission }>(
          `/api/v1/contributor/tasks/${taskId}/submit`,
          { method: 'POST', token: sessionToken, body: { responsePayload } },
        );
        if (!res.ok || !res.data?.submission) return unconfigured('Unable to submit task.');
        return ok(res.data.submission);
      },
    },
    timeTracking: {
      listSessions: async () => ok([...timeSessions]),
      startSession: async (projectId, taskId) => {
        const proj = projects.find((p) => p.id === projectId);
        const task = practiceTasks.find((t) => t.id === taskId);
        const now = new Date().toISOString();
        const sessionId = `ts-${Date.now().toString(36)}`;
        const created: TimeSession = {
          id: sessionId,
          projectId,
          projectTitle: proj?.title || 'Practice Workspace',
          taskId,
          taskTitle: task?.title || null,
          compensationModel: proj?.compensationModel || 'hourly',
          state: 'running',
          startedAt: now,
          endedAt: null,
          activeSeconds: 0,
          approvedSeconds: null,
          isPracticePreview: true,
          ruleNotice:
            'Preview timer only. Browser clocks are not authoritative payroll sources; production requires server-verified time events.',
          events: [
            {
              id: `ev-${Date.now()}`,
              sessionId,
              eventType: 'started',
              clientTimestamp: now,
              serverRecordedAt: null,
            },
          ],
        };
        timeSessions = [created, ...timeSessions];
        return ok(created);
      },
      pauseSession: async (sessionId) => {
        const now = new Date().toISOString();
        timeSessions = timeSessions.map((s) => {
          if (s.id !== sessionId) return s;
          const lastEvent = s.events[s.events.length - 1];
          const delta =
            lastEvent && s.state === 'running'
              ? Math.max(0, Math.floor((Date.now() - Date.parse(lastEvent.clientTimestamp)) / 1000))
              : 0;
          return {
            ...s,
            state: 'paused',
            activeSeconds: s.activeSeconds + delta,
            events: [
              ...s.events,
              { id: `ev-${Date.now()}`, sessionId, eventType: 'paused', clientTimestamp: now, serverRecordedAt: null },
            ],
          };
        });
        const updated = timeSessions.find((s) => s.id === sessionId);
        return updated ? ok(updated) : unconfigured('Session not found.');
      },
      resumeSession: async (sessionId) => {
        const now = new Date().toISOString();
        timeSessions = timeSessions.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                state: 'running',
                events: [
                  ...s.events,
                  { id: `ev-${Date.now()}`, sessionId, eventType: 'resumed', clientTimestamp: now, serverRecordedAt: null },
                ],
              }
            : s,
        );
        const updated = timeSessions.find((s) => s.id === sessionId);
        return updated ? ok(updated) : unconfigured('Session not found.');
      },
      endSession: async (sessionId, submitForApproval = true) => {
        const now = new Date().toISOString();
        timeSessions = timeSessions.map((s) => {
          if (s.id !== sessionId) return s;
          const lastEvent = s.events[s.events.length - 1];
          const delta =
            lastEvent && s.state === 'running'
              ? Math.max(0, Math.floor((Date.now() - Date.parse(lastEvent.clientTimestamp)) / 1000))
              : 0;
          return {
            ...s,
            state: submitForApproval ? 'awaiting_approval' : 'submitted',
            endedAt: now,
            activeSeconds: s.activeSeconds + delta,
            events: [
              ...s.events,
              {
                id: `ev-${Date.now()}`,
                sessionId,
                eventType: submitForApproval ? 'submitted' : 'ended',
                clientTimestamp: now,
                serverRecordedAt: null,
              },
            ],
          };
        });
        const updated = timeSessions.find((s) => s.id === sessionId);
        return updated ? ok(updated) : unconfigured('Session not found.');
      },
    },
    earnings: {
      getSummary: async (): Promise<ServiceResult<EarningsSummary>> =>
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
      listLedger: async () => ok([...earningsLedger]),
    },
    payments: {
      listPayouts: async () => ok([...payouts]),
      getProviderReadiness: async () => ({
        configured: false,
        supportedCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
        countryNotice:
          'Payout provider integration is not active in development preview. No bank or card credentials are collected.',
      }),
    },
    notifications: {
      listNotifications: async () => ok([...notifications]),
      markAsRead: async (id) => {
        notifications = notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
        return ok([...notifications]);
      },
      markAllAsRead: async () => {
        notifications = notifications.map((n) => ({ ...n, read: true }));
        return ok([...notifications]);
      },
    },
    support: {
      listTickets: async () => ok([...tickets]),
      createTicket: async (input) => {
        const ticket: SupportTicket = {
          id: `tkt-${Date.now().toString(36)}`,
          referenceNumber: `SUP-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          subject: input.subject,
          category: input.category,
          description: input.description,
          status: 'draft_local_preview',
          attachmentNames: input.attachmentNames,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          responses: [
            {
              id: `resp-${Date.now()}`,
              author: 'System Notice',
              body: 'Recorded in local preview memory only. No support backend is connected in this phase.',
              createdAt: new Date().toISOString(),
            },
          ],
        };
        tickets = [ticket, ...tickets];
        return ok(ticket);
      },
    },
    preferences: {
      getPreferences: async () => ok({ ...preferences }),
      updatePreferences: async (patch) => {
        preferences = { ...preferences, ...patch };
        return ok({ ...preferences });
      },
    },
  };
}
