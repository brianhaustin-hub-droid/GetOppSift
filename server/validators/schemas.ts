import { z } from 'zod';

export const previewLoginSchema = z.object({
  role: z.enum(['contributor', 'company', 'admin']),
});

export const previewRegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  accountType: z.enum(['contributor', 'company']),
  countryCode: z.string().trim().min(2).max(60),
  organizationName: z.string().trim().max(160).optional(),
});

export const portfolioUpdateSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens only.')
    .optional(),
  visibility: z.enum(['public', 'unlisted', 'private']).optional(),
  theme: z
    .enum([
      'clean_professional',
      'technical_expert',
      'researcher_academic',
      'creative_specialist',
      'finance_professional',
    ])
    .optional(),
  allowCompanyEnquiries: z.boolean().optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  headline: z.string().trim().max(180).optional(),
  country: z.string().trim().max(80).optional(),
  timezone: z.string().trim().max(80).optional(),
  languagesSummary: z.string().trim().max(180).optional(),
  availabilityStatus: z
    .enum(['available_now', 'limited_availability', 'unavailable'])
    .optional(),
  executiveBio: z.string().trim().max(2500).optional(),
  valueProposition: z.string().trim().max(600).optional(),
  focusAreas: z.array(z.string().trim().max(80)).max(20).optional(),
  domainTags: z.array(z.string().trim().max(80)).max(20).optional(),
  aiWorkflowExperience: z.array(z.string().trim().max(100)).max(25).optional(),
  toolsAndTechnologies: z.array(z.string().trim().max(80)).max(30).optional(),
  skillsPassport: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        skillName: z.string().trim().min(1).max(80),
        category: z.string().trim().min(1).max(60),
        source: z.enum(['self_declared']),
        proficiencyLevel: z.enum(['foundational', 'intermediate', 'advanced', 'specialist']),
        evidenceLabel: z.string().trim().max(160),
        verifiedAt: z.null(),
      }),
    )
    .max(40)
    .optional(),
  caseStudies: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        title: z.string().trim().min(2).max(160),
        domain: z.string().trim().max(80),
        rolePlayed: z.string().trim().max(100),
        problemStatement: z.string().trim().max(1200),
        approachMethodology: z.string().trim().max(1200),
        deliverableSummary: z.string().trim().max(1200),
        measurableOutcome: z.string().trim().max(800),
        skillsApplied: z.array(z.string().trim().max(60)).max(12),
        redactionConfirmed: z.literal(true),
        externalUrl: z.string().trim().max(300).optional(),
      }),
    )
    .max(15)
    .optional(),
  workSamples: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        title: z.string().trim().min(2).max(140),
        sampleType: z.enum([
          'writing',
          'code_excerpt',
          'evaluation_critique',
          'design_document',
          'link',
        ]),
        summary: z.string().trim().max(600),
        contentOrUrl: z.string().trim().max(3000),
        skills: z.array(z.string().trim().max(50)).max(10),
      }),
    )
    .max(20)
    .optional(),
  publications: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        title: z.string().trim().min(2).max(180),
        venue: z.string().trim().max(140),
        year: z.string().trim().max(16),
        url: z.string().trim().max(300).optional(),
        summary: z.string().trim().max(600),
      }),
    )
    .max(20)
    .optional(),
  externalLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        url: z.string().trim().url().max(300),
      }),
    )
    .max(10)
    .optional(),
  preferredEngagementModels: z.array(z.string().trim().max(60)).max(10).optional(),
  weeklyCapacity: z.string().trim().max(80).optional(),
});

export const companyOnboardingSchema = z.object({
  name: z.string().trim().min(2).max(160),
  legalEntityName: z.string().trim().max(180).optional(),
  industry: z.string().trim().min(2).max(100),
  website: z
    .string()
    .trim()
    .max(240)
    .refine((v) => v === '' || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), {
      message: 'Website must be a valid http:// or https:// URL.',
    })
    .optional(),
  country: z.string().trim().min(2).max(80),
  timezone: z.string().trim().min(2).max(80),
  billingCurrency: z.string().trim().min(3).max(8),
  billingContactEmail: z.string().trim().email().max(254),
  primaryRepresentative: z.string().trim().min(2).max(120),
  onboardingStep: z.number().int().min(1).max(10),
  onboardingCompleted: z.boolean().optional(),
  projectGoals: z.array(z.string().trim().max(100)).max(12).optional(),
  domainFocus: z.array(z.string().trim().max(80)).max(20).optional(),
  preferredWorkforceSize: z.string().trim().max(80).optional(),
  securityNotes: z.string().trim().max(1200).optional(),
  confidentialityAccepted: z.boolean().optional(),
});

export function onboardingCompletionErrors(
  data: z.infer<typeof companyOnboardingSchema>,
): string[] {
  const missing: string[] = [];
  if (!data.name || data.name.trim().length < 2) missing.push('Organization name');
  if (!data.industry || data.industry.trim().length < 2) missing.push('Industry');
  if (!data.website || !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(data.website)) {
    missing.push('Company website');
  }
  if (!data.country || data.country.trim().length < 2) missing.push('Country');
  if (!data.timezone || data.timezone.trim().length < 2) missing.push('Operating timezone');
  if (!data.primaryRepresentative || data.primaryRepresentative.trim().length < 2) {
    missing.push('Primary authorized representative');
  }
  if (!data.billingContactEmail) missing.push('Billing contact email');
  if (!data.confidentialityAccepted) missing.push('Security & confidentiality acknowledgement');
  if (data.onboardingStep !== 10) missing.push('Final review step');
  return missing;
}

export const projectInvitationRespondSchema = z.object({
  action: z.enum(['accept', 'decline']),
});

export const companyTeamInviteSchema = z.object({
  email: z.string().trim().email().max(254),
  role: z.enum(['admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
});

export const companyProjectCreateSchema = z.object({
  title: z.string().trim().min(4).max(160),
  shortDescription: z.string().trim().min(15).max(2000),
  workflowType: z.string().trim().min(2).max(80),
  domains: z.array(z.string().trim().max(80)).min(1).max(15),
  requiredSkills: z.array(z.string().trim().max(80)).max(20),
  requiredLanguages: z.array(z.string().trim().max(60)).min(1).max(15),
  eligibleCountries: z.array(z.string().trim().max(80)).min(1).max(40),
  experienceLevel: z.enum(['entry', 'intermediate', 'senior', 'specialist']),
  identityVerificationRequired: z.boolean(),
  linkedInVerificationRequired: z.boolean(),
  assessmentRequired: z.boolean(),
  dataTypes: z.array(z.string().trim().max(60)).min(1).max(12),
  datasetId: z.string().trim().max(80).nullable().optional(),
  targetContributorCount: z.number().int().min(1).max(5000),
  visibility: z.enum(['public', 'invite_only', 'qualified_pool']),
  startDate: z.string().trim().max(40),
  endDate: z
    .string()
    .trim()
    .max(40)
    .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'End date must be a valid date.' }),
  expectedWeeklyHours: z.number().min(1).max(80),
  milestones: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        title: z.string().trim().min(2).max(140),
        dueDate: z.string().trim().max(40),
        deliverableSummary: z.string().trim().max(400),
        status: z.enum(['pending', 'in_progress', 'completed']).optional(),
      }),
    )
    .max(20),
  compensationModel: z.enum(['hourly', 'task_based']),
  rateAmount: z.number().min(0).max(5000).nullable(),
  currency: z.string().trim().min(3).max(8),
  estimatedTaskCount: z.number().int().min(0).max(1000000),
  estimatedHoursTotal: z.number().min(0).max(1000000),
  qualityMode: z.enum([
    'single_review',
    'double_review',
    'multiple_review',
    'consensus',
    'escalation',
  ]),
  samplingPercentage: z.number().min(1).max(100),
  rubricCriteria: z.array(z.string().trim().max(120)).min(1).max(12),
  confidentialityAgreed: z.boolean(),
  ipTermsAgreed: z.boolean(),
  submitAction: z.enum(['draft', 'submit']).default('draft'),
});

export const companyInvitationCreateSchema = z.object({
  projectId: z.string().trim().min(1).max(80),
  contributorUid: z.string().trim().min(1).max(80),
  message: z.string().trim().min(10).max(1000),
});

export const qaReviewDecisionSchema = z.object({
  status: z.enum(['approved', 'revision_requested', 'rejected', 'escalated']),
  reviewerNotes: z.string().trim().min(3).max(2000),
  rubricScores: z.record(z.string(), z.number().min(1).max(5)),
});

export const datasetCreateSchema = z.object({
  name: z.string().trim().min(2).max(140),
  projectId: z.string().trim().max(80).nullable(),
  dataTypes: z.array(z.string().trim().min(1).max(60)).min(1).max(10),
  schemaSummary: z.string().trim().min(5).max(800),
  itemCount: z.number().int().min(0).max(10000000),
  retentionDays: z.number().int().min(1).max(3650),
  piiRedactionPolicy: z.string().trim().min(3).max(300),
});

export const datasetUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(140).optional(),
    projectId: z.string().trim().max(80).nullable().optional(),
    dataTypes: z.array(z.string().trim().min(1).max(60)).min(1).max(10).optional(),
    schemaSummary: z.string().trim().min(5).max(800).optional(),
    itemCount: z.number().int().min(0).max(10000000).optional(),
    retentionDays: z.number().int().min(1).max(3650).optional(),
    piiRedactionPolicy: z.string().trim().min(3).max(300).optional(),
    status: z.enum(['schema_validated', 'archived']).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one dataset field is required.',
  });

export const companyNotificationCategorySchema = z.enum([
  'project',
  'quality',
  'talent',
  'billing',
  'system',
]);

export const companyPreferencesUpdateSchema = z
  .object({
    inAppNotifications: z.boolean().optional(),
    emailNotifications: z.boolean().optional(),
    notificationCategories: z
      .object({
        project: z.boolean().optional(),
        quality: z.boolean().optional(),
        talent: z.boolean().optional(),
        billing: z.boolean().optional(),
        system: z.boolean().optional(),
      })
      .optional(),
    timezone: z.string().trim().min(1).max(80).optional(),
    dateFormat: z.enum(['locale', 'iso']).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one preference field is required.',
  });

export function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export const adminCsvImportSchema = z.object({
  csvText: z.string().trim().min(10).max(500000),
  publishImmediately: z.boolean().default(false),
  dryRun: z.boolean().default(true),
});

export const adminVerificationDecisionSchema = z.object({
  status: z.enum(['verified', 'rejected', 'action_required']),
  reviewerNotes: z.string().trim().min(3).max(1000),
});

export const adminQuestionCreateSchema = z.object({
  domain: z.string().trim().min(2).max(80),
  format: z.enum([
    'multiple_choice',
    'written_critique',
    'ai_comparison',
    'fact_checking',
    'coding',
    'language',
  ]),
  difficulty: z.enum(['foundational', 'intermediate', 'advanced', 'specialist']),
  prompt: z.string().trim().min(10).max(2000),
  rubricNotes: z.string().trim().min(5).max(1500),
  tags: z.array(z.string().trim().max(40)).max(10),
});

export const adminAssessmentCreateSchema = z.object({
  title: z.string().trim().min(4).max(160),
  category: z.string().trim().min(2).max(80),
  version: z.string().trim().min(1).max(24),
  passingScorePercent: z.number().int().min(40).max(100),
  timeLimitMinutes: z.number().int().min(5).max(240).nullable(),
  questionIds: z.array(z.string().trim().min(1).max(64)).min(1).max(50),
});

export const adminPlatformSettingsSchema = z.object({
  defaultSamplingRatePercent: z.number().int().min(5).max(100),
  enforceTwoPersonReviewForEscalations: z.boolean(),
  supportedCurrencies: z.array(z.string().trim().min(3).max(8)).min(1).max(20),
});
