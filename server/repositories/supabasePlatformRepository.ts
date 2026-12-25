import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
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
  TimeEvent,
  TimeSession,
} from '../../src/types/contributorPlatform';
import type {
  AdminAssessmentDefinition,
  AdminAuditEvent,
  AdminDisputeRecord,
  AdminPlatformSettings,
  AdminQuestionBankItem,
  AdminVerificationQueueItem,
  CompanyAnalyticsSummary,
  CompanyDataset,
  CompanyInvitationRecord,
  CompanyInvoice,
  CompanyNotificationCategory,
  CompanyNotificationItem,
  CompanyOrganization,
  CompanyUserPreferences,
  CompanyProject,
  CompanyQAReviewItem,
  CompanyTaskBatch,
  CompanyTeamInvitation,
  ContributorMatchCandidate,
  ContributorPortfolio,
  OrganizationMember,
} from '../../src/types/platformExtended';
import type { Opportunity } from '../../src/types/opportunity';
import { getSupabaseAdminClient } from '../config/supabase';
import { isStorageConfigured } from '../services/storage';
import { applyAuditedMutation } from './auditedMutation';
import { normalizeAuditFilters, sanitizeAuditMetadata, type AuditLogFilters, type AuditLogPage } from '../services/auditLogQuery';

export class PersistenceUnavailableError extends Error {
  constructor() {
    super('Supabase persistent storage is not configured.');
  }
}

type Row = Record<string, unknown>;

export function adminClient(): SupabaseClient {
  const client = getSupabaseAdminClient();
  if (!client) throw new PersistenceUnavailableError();
  return client;
}

export function fail(message: string, status = 500, code = 'persistence_error') {
  return { ok: false as const, status, code, message };
}

function iso(value: unknown): string {
  if (!value) return new Date().toISOString();
  return new Date(String(value)).toISOString();
}

function isoOrNull(value: unknown): string | null {
  return value ? new Date(String(value)).toISOString() : null;
}

function arr(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => String(v)) : [];
}

function obj<T = Record<string, unknown>>(value: unknown, fallback: T): T {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as T) : fallback;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'contributor'
  );
}

export async function writeAudit(input: {
  actorId?: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  requestId?: string;
  metadata?: Record<string, unknown>;
  throwOnError?: boolean;
}): Promise<void> {
  try {
    const { error } = await adminClient().from('audit_logs').insert({
      actor_id: input.actorId || null,
      actor_email: input.actorEmail,
      actor_role: input.actorRole,
      action: input.action,
      target_type: input.targetType,
      target_id: input.targetId,
      summary: input.summary,
      request_id: input.requestId || '',
      metadata: input.metadata || {},
    });
    if (error) throw error;
  } catch (err) {
    if (input.throwOnError) throw err;
    // Audit failure must not expose credentials or crash a completed operation.
  }
}

export async function createOrganizationNotification(
  orgId: string,
  input: {
    category: CompanyNotificationCategory;
    title: string;
    body: string;
    href: string;
    eventKey?: string;
  },
): Promise<CompanyNotificationItem | null> {
  try {
    const admin = adminClient();
    if (input.eventKey) {
      const { data: existing } = await admin
        .from('notifications')
        .select('id')
        .eq('recipient_organization_id', orgId)
        .eq('event_key', input.eventKey)
        .maybeSingle<Row>();
      if (existing) return null;
    }
    const { data, error } = await admin
      .from('notifications')
      .insert({
        recipient_organization_id: orgId,
        category: input.category,
        title: input.title,
        summary: input.body,
        detail: input.body,
        action_href: input.href,
        event_key: input.eventKey || null,
      })
      .select('*')
      .single<Row>();
    if (error) {
      if ((error as { code?: string }).code === '23505') return null;
      throw error;
    }
    return {
      id: String(data.id),
      category: input.category,
      title: String(data.title),
      body: String(data.summary || data.detail || ''),
      href: String(data.action_href || input.href),
      read: Boolean(data.read),
      createdAt: iso(data.created_at),
      ...(data.event_key ? { eventKey: String(data.event_key) } : {}),
    };
  } catch {
    // Notification delivery must not fail the primary workflow.
    return null;
  }
}

// ---------------------------------------------------------------------------
// Contributor profile and portfolio
// ---------------------------------------------------------------------------

export async function getOrCreateContributorProfile(user: {
  uid: string;
  displayName: string;
  email: string;
  countryCode?: string;
}): Promise<ContributorProfile> {
  const admin = adminClient();
  const { data: existing, error } = await admin
    .from('contributor_profiles')
    .select('*')
    .eq('user_id', user.uid)
    .maybeSingle<Row>();
  if (error) throw error;

  if (!existing) {
    const slug = `${slugify(user.displayName)}-${crypto.randomBytes(3).toString('hex')}`;
    const { data: created, error: insertError } = await admin
      .from('contributor_profiles')
      .insert({
        user_id: user.uid,
        slug,
        full_name: user.displayName || 'OppSift Contributor',
        legal_name: '',
        country_code: user.countryCode || '',
        timezone: 'UTC',
        work_preferences: { email: user.email },
      })
      .select('*')
      .single<Row>();
    if (insertError) throw insertError;
    return mapContributorProfile(user.uid, created, user.email, []);
  }

  return mapContributorProfile(user.uid, existing, user.email, await listSkills(user.uid));
}

async function listSkills(uid: string): Promise<Row[]> {
  const { data, error } = await adminClient()
    .from('contributor_skills')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []) as Row[];
}

function mapContributorProfile(
  uid: string,
  row: Row,
  emailFallback: string,
  skillsRows: Row[],
): ContributorProfile {
  const prefs = obj<Record<string, unknown>>(row.work_preferences, {});
  const education = Array.isArray(row.education) ? (row.education as ContributorProfile['education']) : [];
  const experience = Array.isArray(row.experience_timeline)
    ? (row.experience_timeline as unknown as ContributorProfile['experience'])
    : [];
  const languages = Array.isArray(row.language_matrix)
    ? (row.language_matrix as unknown as ContributorProfile['languages'])
    : [];
  const certifications = Array.isArray(row.certifications)
    ? (row.certifications as unknown as string[])
    : [];
  return {
    uid,
    legalName: String(row.legal_name || ''),
    displayName: String(row.full_name || ''),
    email: String(prefs.email || emailFallback || ''),
    countryCode: String(row.country_code || ''),
    cityOrRegion: String(prefs.cityOrRegion || ''),
    countryEligibilityConfirmed: Boolean(prefs.countryEligibilityConfirmed),
    timezone: String(row.timezone || 'UTC'),
    preferredLanguage: String(prefs.preferredLanguage || 'English'),
    headline: String(row.headline || ''),
    professionalSummary: String(row.professional_summary || row.executive_bio || ''),
    currentProfessionalStatus: String(row.current_professional_status || ''),
    industry: String(row.industry || ''),
    yearsOfExperience: row.years_of_experience === null || row.years_of_experience === undefined
      ? null
      : Number(row.years_of_experience),
    areasOfExpertise: arr(row.areas_of_expertise),
    professionalInterests: arr(row.professional_interests),
    education,
    experience,
    skills: skillsRows.map((s) => ({
      id: String(s.id),
      name: String(s.skill_name),
      category: String(s.category || ''),
      selfDeclaredLevel:
        s.proficiency_level === 'intermediate'
          ? 'proficient'
          : (String(s.proficiency_level || 'foundational') as 'foundational' | 'proficient' | 'advanced' | 'specialist'),
      verificationStatus:
        s.source === 'self_declared'
          ? 'self_declared'
          : s.source === 'assessment_tested'
            ? 'assessed'
            : 'verified',
    })),
    languages,
    documents: Array.isArray(prefs.documents)
      ? (prefs.documents as ContributorProfile['documents'])
      : [],
    portfolioUrl: String(row.portfolio_url || ''),
    personalWebsite: String(row.personal_website || ''),
    githubUrl: String(row.github_url || ''),
    otherLinks: arr(row.other_links),
    certifications,
    workPreferences: {
      preferredCompensationModels: arr(row.preferred_engagement_models) as ContributorProfile['workPreferences']['preferredCompensationModels'],
      weeklyHoursAvailable: String(row.weekly_capacity || ''),
      remotePreferred: prefs.remotePreferred !== false,
    },
    onboardingCompleted: Boolean(row.onboarding_completed),
    onboardingCompletedAt: isoOrNull(row.onboarding_completed_at),
    consentAcceptedAt: isoOrNull(row.consent_accepted_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function updateContributorProfile(
  uid: string,
  patch: Partial<ContributorProfile>,
): Promise<ContributorProfile> {
  const admin = adminClient();
  const current = await getOrCreateContributorProfile({
    uid,
    displayName: patch.displayName || 'OppSift Contributor',
    email: patch.email || '',
  });
  const merged: ContributorProfile = { ...current, ...patch, uid };
  const { error } = await admin
    .from('contributor_profiles')
    .update({
      full_name: merged.displayName,
      legal_name: merged.legalName,
      headline: merged.headline,
      country_code: merged.countryCode,
      timezone: merged.timezone || 'UTC',
      availability_status: 'available_now',
      executive_bio: merged.professionalSummary,
      value_proposition: merged.headline,
      professional_summary: merged.professionalSummary,
      current_professional_status: merged.currentProfessionalStatus,
      industry: merged.industry,
      years_of_experience: merged.yearsOfExperience,
      areas_of_expertise: merged.areasOfExpertise,
      professional_interests: merged.professionalInterests,
      education: merged.education,
      experience_timeline: merged.experience,
      language_matrix: merged.languages,
      certifications: merged.certifications,
      external_links: merged.otherLinks.map((url) => ({ label: 'Link', url })),
      preferred_engagement_models: merged.workPreferences.preferredCompensationModels,
      weekly_capacity: merged.workPreferences.weeklyHoursAvailable,
      portfolio_url: merged.portfolioUrl,
      personal_website: merged.personalWebsite,
      github_url: merged.githubUrl,
      other_links: merged.otherLinks,
      work_preferences: {
        email: merged.email,
        cityOrRegion: merged.cityOrRegion,
        countryEligibilityConfirmed: merged.countryEligibilityConfirmed,
        preferredLanguage: merged.preferredLanguage,
        remotePreferred: merged.workPreferences.remotePreferred,
        documents: merged.documents,
      },
      onboarding_completed: merged.onboardingCompleted,
      onboarding_completed_at: merged.onboardingCompletedAt,
      consent_accepted_at: merged.consentAcceptedAt,
    })
    .eq('user_id', uid);
  if (error) throw error;

  // Replace only self-declared skills. Server-verified skills are preserved.
  await admin
    .from('contributor_skills')
    .delete()
    .eq('user_id', uid)
    .eq('source', 'self_declared');
  if (merged.skills.length > 0) {
    const { error: skillError } = await admin.from('contributor_skills').insert(
      merged.skills.map((s) => ({
        user_id: uid,
        skill_name: s.name,
        category: s.category || 'General',
        source: 'self_declared',
        proficiency_level:
          s.selfDeclaredLevel === 'proficient' ? 'intermediate' : s.selfDeclaredLevel,
      })),
    );
    if (skillError) throw skillError;
  }
  return getOrCreateContributorProfile({
    uid,
    displayName: merged.displayName,
    email: merged.email,
    countryCode: merged.countryCode,
  });
}

function mapPortfolioRow(
  uid: string,
  row: Row,
  user: { displayName: string; email: string; countryCode?: string },
  skills: Row[],
): ContributorPortfolio {
  const prefs = obj<Record<string, unknown>>(row.work_preferences, {});
  const inputs = obj<Partial<ContributorPortfolio>>(prefs.portfolio, {});
  const profile = mapContributorProfile(uid, row, user.email, skills);
  const base: ContributorPortfolio = {
    uid,
    slug: String(row.slug),
    visibility: (String(row.visibility || 'private') as ContributorPortfolio['visibility']),
    theme: String(row.theme || 'clean_professional') as ContributorPortfolio['theme'],
    allowCompanyEnquiries: Boolean(row.allow_company_enquiries),
    fullName: String(row.full_name || user.displayName),
    headline: String(row.headline || 'OppSift Contributor'),
    country: String(row.country || row.country_code || ''),
    timezone: String(row.timezone || 'UTC'),
    languagesSummary: String(row.languages_summary || ''),
    availabilityStatus: String(row.availability_status || 'available_now') as ContributorPortfolio['availabilityStatus'],
    executiveBio: String(row.executive_bio || ''),
    valueProposition: String(row.value_proposition || ''),
    focusAreas: arr(row.focus_areas),
    domainTags: arr(row.domain_tags),
    aiWorkflowExperience: arr(row.ai_workflow_experience),
    toolsAndTechnologies: arr(row.tools_and_technologies),
    verifiedBadges: Array.isArray(row.verified_badges) ? (row.verified_badges as ContributorPortfolio['verifiedBadges']) : [],
    skillsPassport: skills.map((s) => ({
      id: String(s.id),
      skillName: String(s.skill_name),
      category: String(s.category || 'General'),
      source: String(s.source || 'self_declared') as ContributorPortfolio['skillsPassport'][number]['source'],
      proficiencyLevel: String(s.proficiency_level || 'foundational') as ContributorPortfolio['skillsPassport'][number]['proficiencyLevel'],
      evidenceLabel: String(s.evidence_label || ''),
      verifiedAt: isoOrNull(s.verified_at),
    })),
    languageMatrix: Array.isArray(row.language_matrix) ? (row.language_matrix as ContributorPortfolio['languageMatrix']) : [],
    experienceTimeline: Array.isArray(row.experience_timeline) ? (row.experience_timeline as ContributorPortfolio['experienceTimeline']) : [],
    caseStudies: Array.isArray(row.case_studies) ? (row.case_studies as ContributorPortfolio['caseStudies']) : [],
    workSamples: Array.isArray(row.work_samples) ? (row.work_samples as ContributorPortfolio['workSamples']) : [],
    publications: Array.isArray(row.publications) ? (row.publications as ContributorPortfolio['publications']) : [],
    education: Array.isArray(row.education) ? (row.education as unknown as ContributorPortfolio['education']) : [],
    certifications: Array.isArray(row.certifications) ? (row.certifications as unknown as ContributorPortfolio['certifications']) : [],
    assessmentHighlights: Array.isArray(inputs.assessmentHighlights) ? inputs.assessmentHighlights : [],
    externalLinks: Array.isArray(row.external_links) ? (row.external_links as ContributorPortfolio['externalLinks']) : [],
    downloads: Array.isArray(row.downloads) ? (row.downloads as ContributorPortfolio['downloads']) : [],
    preferredEngagementModels: arr(row.preferred_engagement_models),
    weeklyCapacity: String(row.weekly_capacity || ''),
    profileViewsCount: row.profile_views_count === null || row.profile_views_count === undefined ? null : Number(row.profile_views_count),
    updatedAt: iso(row.updated_at),
    isPreviewRecord: false,
  };
  return base;
}

export async function getPortfolio(uid: string, user: {
  displayName: string;
  email: string;
  countryCode?: string;
}): Promise<ContributorPortfolio> {
  await getOrCreateContributorProfile({ uid, ...user });
  const admin = adminClient();
  const { data: row, error } = await admin
    .from('contributor_profiles')
    .select('*')
    .eq('user_id', uid)
    .single<Row>();
  if (error) throw error;
  const skills = await listSkills(uid);
  return mapPortfolioRow(uid, row, user, skills);
}

export async function updatePortfolio(
  uid: string,
  patch: Record<string, unknown>,
): Promise<ContributorPortfolio> {
  const admin = adminClient();
  const portfolio = await getPortfolio(uid, {
    displayName: String(patch.fullName || 'OppSift Contributor'),
    email: '',
  });
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.slug !== undefined) {
    if (typeof patch.slug !== 'string') {
      throw Object.assign(new Error('Portfolio slug must be text.'), { status: 400, code: 'validation_error' });
    }
    const slug = patch.slug.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 80) {
      throw Object.assign(new Error('Portfolio slug must use lowercase letters, numbers and single hyphens (3-80 characters).'), { status: 400, code: 'validation_error' });
    }
    const { data: conflict, error: slugError } = await admin
      .from('contributor_profiles')
      .select('user_id')
      .eq('slug', slug)
      .neq('user_id', uid)
      .maybeSingle<Row>();
    if (slugError) throw slugError;
    if (conflict) {
      throw Object.assign(new Error('That custom portfolio slug is already assigned.'), { status: 409, code: 'slug_taken' });
    }
    update.slug = slug;
  }
  if (patch.visibility !== undefined) {
    if (!['private', 'unlisted', 'public'].includes(String(patch.visibility))) {
      throw Object.assign(new Error('Invalid portfolio visibility.'), { status: 400, code: 'validation_error' });
    }
    update.visibility = String(patch.visibility);
  }
  if (patch.theme !== undefined) {
    if (typeof patch.theme !== 'string') {
      throw Object.assign(new Error('Invalid portfolio theme.'), { status: 400, code: 'validation_error' });
    }
    update.theme = patch.theme;
  }
  if (typeof patch.allowCompanyEnquiries === 'boolean') update.allow_company_enquiries = patch.allowCompanyEnquiries;
  if (typeof patch.fullName === 'string') update.full_name = patch.fullName;
  if (typeof patch.headline === 'string') update.headline = patch.headline;
  if (typeof patch.country === 'string') update.country = patch.country;
  if (typeof patch.timezone === 'string') update.timezone = patch.timezone;
  if (typeof patch.languagesSummary === 'string') update.languages_summary = patch.languagesSummary;
  if (typeof patch.availabilityStatus === 'string') update.availability_status = patch.availabilityStatus;
  if (typeof patch.executiveBio === 'string') update.executive_bio = patch.executiveBio;
  if (typeof patch.valueProposition === 'string') update.value_proposition = patch.valueProposition;
  if (Array.isArray(patch.focusAreas)) update.focus_areas = patch.focusAreas;
  if (Array.isArray(patch.domainTags)) update.domain_tags = patch.domainTags;
  if (Array.isArray(patch.aiWorkflowExperience)) update.ai_workflow_experience = patch.aiWorkflowExperience;
  if (Array.isArray(patch.toolsAndTechnologies)) update.tools_and_technologies = patch.toolsAndTechnologies;
  if (Array.isArray(patch.caseStudies)) update.case_studies = patch.caseStudies;
  if (Array.isArray(patch.workSamples)) update.work_samples = patch.workSamples;
  if (Array.isArray(patch.publications)) update.publications = patch.publications;
  if (Array.isArray(patch.externalLinks)) update.external_links = patch.externalLinks;
  if (Array.isArray(patch.preferredEngagementModels)) update.preferred_engagement_models = patch.preferredEngagementModels;
  if (typeof patch.weeklyCapacity === 'string') update.weekly_capacity = patch.weeklyCapacity;

  // Keep existing portfolio-only fields in work_preferences.
  const { data: row } = await admin
    .from('contributor_profiles')
    .select('work_preferences')
    .eq('user_id', uid)
    .maybeSingle<Row>();
  const prefs = obj<Record<string, unknown>>(row?.work_preferences, {});
  prefs.portfolio = {
    ...obj<Record<string, unknown>>(prefs.portfolio, {}),
    ...(Array.isArray(patch.assessmentHighlights) ? { assessmentHighlights: patch.assessmentHighlights } : {}),
  };
  update.work_preferences = prefs;

  const { error } = await admin.from('contributor_profiles').update(update).eq('user_id', uid);
  if (error) throw error;
  if (Array.isArray(patch.skillsPassport)) {
    await admin.from('contributor_skills').delete().eq('user_id', uid).eq('source', 'self_declared');
    const skills = (patch.skillsPassport as Array<Record<string, unknown>>).filter(
      (s) => s.source === 'self_declared',
    );
    if (skills.length > 0) {
      const { error: se } = await admin.from('contributor_skills').insert(
        skills.map((s) => ({
          user_id: uid,
          skill_name: String(s.skillName || ''),
          category: String(s.category || 'General'),
          source: 'self_declared',
          proficiency_level: String(s.proficiencyLevel || 'foundational'),
          evidence_label: String(s.evidenceLabel || ''),
        })),
      );
      if (se) throw se;
    }
  }
  return getPortfolio(uid, { displayName: portfolio.fullName, email: '' });
}

export async function getPublicPortfolio(slug: string): Promise<ContributorPortfolio | null> {
  const admin = adminClient();
  const { data: row, error } = await admin
    .from('contributor_profiles')
    .select('*')
    .eq('slug', slug)
    .in('visibility', ['public', 'unlisted'])
    .maybeSingle<Row>();
  if (error || !row) return null;
  const uid = String(row.user_id);
  const portfolio = await getPortfolio(uid, {
    displayName: String(row.full_name || 'OppSift Contributor'),
    email: '',
  });
  await admin
    .from('contributor_profiles')
    .update({ profile_views_count: (Number(row.profile_views_count) || 0) + 1 })
    .eq('user_id', uid);
  return { ...portfolio, uid: undefined as unknown as string };
}

// ---------------------------------------------------------------------------
// Verification
// ---------------------------------------------------------------------------

export const OPP_SIFT_IDENTITY_PROVIDER_NAME = 'OppSift Identity Verification';

function mapCaseStatusToVerificationStatus(status: string): ContributorVerification['status'] {
  switch (status) {
    case 'data_extracted':
    case 'structural_validated':
    case 'integrity_checked':
      return 'pending';
    case 'manual_review_required':
    case 'technical_failure':
      return 'manual_review_required';
    case 'verified':
      return 'verified';
    case 'failed':
      return 'failed';
    case 'appealed':
      return 'under_review';
    default:
      return 'not_started';
  }
}

// Status shown in the contributor workspace comes from the first-party
// OppSift identity case table. The older contributor_identity_verifications
// row is only a fallback for accounts without an identity case.
export async function getIdentityVerification(uid: string): Promise<ContributorVerification> {
  const admin = adminClient();
  const { data: caseRow, error: caseError } = await admin
    .from('identity_verification_cases')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<Row>();
  if (!caseError && caseRow) {
    return {
      uid,
      providerName: OPP_SIFT_IDENTITY_PROVIDER_NAME,
      providerConfigured: true,
      countryCode: caseRow.country_code ? String(caseRow.country_code) : null,
      selectedDocumentType: (caseRow.document_type || null) as ContributorVerification['selectedDocumentType'],
      status: mapCaseStatusToVerificationStatus(String(caseRow.status || 'not_started')),
      providerSessionReference: null,
      lastUpdatedAt: isoOrNull(caseRow.updated_at),
      reviewerMessage: null,
    };
  }
  const { data, error } = await admin
    .from('contributor_identity_verifications')
    .select('*')
    .eq('user_id', uid)
    .maybeSingle<Row>();
  if (error) throw error;
  return mapIdentity(uid, data);
}

function mapIdentity(uid: string, row: Row | null): ContributorVerification {
  return {
    uid,
    providerName: OPP_SIFT_IDENTITY_PROVIDER_NAME,
    providerConfigured: true,
    countryCode: row?.country_code ? String(row.country_code) : null,
    selectedDocumentType: (row?.selected_document_type || null) as ContributorVerification['selectedDocumentType'],
    status: String(row?.status || 'not_started') as ContributorVerification['status'],
    providerSessionReference: null,
    lastUpdatedAt: isoOrNull(row?.last_updated_at),
    reviewerMessage:
      row?.reviewer_message && !/partner|provider/i.test(String(row.reviewer_message))
        ? String(row.reviewer_message)
        : null,
  };
}

export async function initiateIdentityVerification(
  uid: string,
  countryCode: string,
  docType: 'passport' | 'national_id' | 'drivers_license',
): Promise<ContributorVerification> {
  const admin = adminClient();
  const { data, error } = await admin
    .from('contributor_identity_verifications')
    .upsert(
      {
        user_id: uid,
        provider_name: OPP_SIFT_IDENTITY_PROVIDER_NAME,
        provider_configured: true,
        country_code: countryCode,
        selected_document_type: docType,
        status: 'manual_review_required',
        reviewer_message: 'OppSift identity verification case opened for review.',
        last_updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single<Row>();
  if (error) throw error;
  return mapIdentity(uid, data);
}

export async function getLinkedInVerification(uid: string): Promise<LinkedInVerification> {
  const admin = adminClient();
  const { data, error } = await admin
    .from('contributor_linkedin_verifications')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<Row>();
  if (error) throw error;
  return mapLinkedIn(uid, data);
}

function mapLinkedIn(uid: string, row: Row | null): LinkedInVerification {
  return {
    uid,
    profileUrl: String(row?.profile_url || ''),
    ownershipConfirmed: Boolean(row?.ownership_confirmed),
    reviewConsentAccepted: Boolean(row?.review_consent_accepted),
    status: String(row?.status || 'not_submitted') as LinkedInVerification['status'],
    submittedAt: isoOrNull(row?.submitted_at),
    reviewedAt: isoOrNull(row?.reviewed_at),
    reviewerFeedback: row?.reviewer_feedback ? String(row.reviewer_feedback) : null,
  };
}

export async function submitLinkedInVerification(
  uid: string,
  payload: { profileUrl: string; ownershipConfirmed: boolean; reviewConsentAccepted: boolean },
): Promise<LinkedInVerification> {
  const admin = adminClient();
  const { data, error } = await admin
    .from('contributor_linkedin_verifications')
    .insert({
      user_id: uid,
      profile_url: payload.profileUrl,
      ownership_confirmed: payload.ownershipConfirmed,
      review_consent_accepted: payload.reviewConsentAccepted,
      status: 'pending_review',
      submitted_at: new Date().toISOString(),
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  return mapLinkedIn(uid, data);
}

// ---------------------------------------------------------------------------
// Assessments
// ---------------------------------------------------------------------------

function mapQuestionPayload(row: Row): Record<string, unknown> {
  const payload = obj<Record<string, unknown>>(row.payload, {});
  // Never send answer keys to the browser.
  const { correctOptionIds: _c, answerKey: _a, correctAnswer: _b, ...safe } = payload;
  return {
    id: String(row.id),
    format: String(row.format || 'written_response'),
    prompt: String(row.prompt || ''),
    instructions: String(safe.instructions || ''),
    ...safe,
  };
}

export async function listPublishedAssessments(): Promise<AssessmentDefinition[]> {
  const admin = adminClient();
  const [{ data: assessments, error }, { data: questions, error: qe }] = await Promise.all([
    admin.from('assessments').select('*').eq('status', 'published').order('created_at'),
    admin.from('assessment_questions').select('*').eq('status', 'published').order('created_at'),
  ]);
  if (error) throw error;
  if (qe) throw qe;
  return ((assessments || []) as Row[]).map((a) => ({
    id: String(a.id),
    title: String(a.title),
    category: String(a.category || 'General Reasoning') as AssessmentDefinition['category'],
    description: String(a.description || ''),
    requiredForOnboarding: Boolean(a.required_for_onboarding),
    estimatedMinutes: null,
    timeLimitMinutes: a.time_limit_minutes === null ? null : Number(a.time_limit_minutes),
    allowSaveAndResume: true,
    retakePolicySummary: 'Retakes are reviewed by OppSift quality operations.',
    skillsTested: arr(a.skills_tested),
    formatSummary: 'Server-assessed qualification',
    instructions: arr(a.instructions),
    preparationNotes: [],
    accessibilityNotes: '',
    eligible: true,
    questions: ((questions || []) as Row[])
      .filter((q) => q.assessment_id === a.id)
      .map(mapQuestionPayload) as unknown as AssessmentDefinition['questions'],
  }));
}

export async function listAssessmentAttempts(uid: string): Promise<AssessmentAttempt[]> {
  const { data, error } = await adminClient()
    .from('assessment_attempts')
    .select('*')
    .eq('contributor_id', uid)
    .order('started_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapAttempt);
}

function mapAttempt(row: Row): AssessmentAttempt {
  return {
    attemptId: String(row.id),
    assessmentId: String(row.assessment_id),
    status: String(row.status) as AssessmentAttempt['status'],
    startedAt: iso(row.started_at),
    lastSavedAt: iso(row.last_saved_at),
    submittedAt: isoOrNull(row.submitted_at),
    answers: obj(row.answers, {}),
  };
}

export async function startAssessmentAttempt(uid: string, assessmentId: string): Promise<AssessmentAttempt> {
  const admin = adminClient();
  const { data: assessment, error } = await admin
    .from('assessments')
    .select('id,status')
    .eq('id', assessmentId)
    .maybeSingle<Row>();
  if (error) throw error;
  if (!assessment || assessment.status !== 'published') {
    const e = new Error('Assessment is not published.');
    (e as Error & { status?: number }).status = 404;
    throw e;
  }
  const { data: existing } = await admin
    .from('assessment_attempts')
    .select('*')
    .eq('assessment_id', assessmentId)
    .eq('contributor_id', uid)
    .eq('status', 'in_progress')
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle<Row>();
  if (existing) return mapAttempt(existing);
  const { data, error: ie } = await admin
    .from('assessment_attempts')
    .insert({ assessment_id: assessmentId, contributor_id: uid, status: 'in_progress', answers: {} })
    .select('*')
    .single<Row>();
  if (ie) throw ie;
  return mapAttempt(data);
}

export async function saveAssessmentDraft(
  uid: string,
  attemptId: string,
  answers: Record<string, unknown>,
): Promise<AssessmentAttempt> {
  const admin = adminClient();
  const { data, error } = await admin
    .from('assessment_attempts')
    .update({ answers, last_saved_at: new Date().toISOString() })
    .eq('id', attemptId)
    .eq('contributor_id', uid)
    .eq('status', 'in_progress')
    .select('*')
    .maybeSingle<Row>();
  if (error) throw error;
  if (!data) {
    const e = new Error('Attempt not found or already submitted.');
    (e as Error & { status?: number }).status = 404;
    throw e;
  }
  return mapAttempt(data);
}

export async function submitAssessmentAttempt(
  uid: string,
  attemptId: string,
  answers: Record<string, unknown>,
): Promise<AssessmentResult> {
  const admin = adminClient();
  const { data: attempt, error } = await admin
    .from('assessment_attempts')
    .select('*')
    .eq('id', attemptId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  if (error) throw error;
  if (!attempt) {
    const e = new Error('Attempt not found.');
    (e as Error & { status?: number }).status = 404;
    throw e;
  }
  if (attempt.status !== 'in_progress') {
    const { data: existingResult } = await admin
      .from('assessment_results')
      .select('*')
      .eq('attempt_id', attemptId)
      .maybeSingle<Row>();
    if (existingResult) return mapAssessmentResult(existingResult);
    const e = new Error('Attempt is already submitted.');
    (e as Error & { status?: number }).status = 409;
    throw e;
  }

  const { data: assessment } = await admin
    .from('assessments')
    .select('*')
    .eq('id', attempt.assessment_id)
    .maybeSingle<Row>();
  const { data: questions } = await admin
    .from('assessment_questions')
    .select('*')
    .eq('assessment_id', attempt.assessment_id);

  const qs = (questions || []) as Row[];
  const submitted = obj<Record<string, Record<string, unknown>>>(answers, {});
  const safeAnswers = Object.keys(submitted).length > 0
    ? submitted
    : obj<Record<string, Record<string, unknown>>>(attempt.answers, {});
  let autoGradable = qs.length > 0;
  let correct = 0;
  for (const q of qs) {
    const payload = obj<Record<string, unknown>>(q.payload, {});
    const key = payload.correctOptionIds || payload.answerKey;
    const answer = safeAnswers[String(q.id)] || {};
    if (Array.isArray(key)) {
      const expected = key.map(String).sort().join('|');
      const selected = arr(answer.selectedOptionIds).sort().join('|');
      if (expected === selected) correct += 1;
    } else if (key !== undefined) {
      if (String(key) === String(answer.textResponse || '').trim()) correct += 1;
    } else {
      autoGradable = false;
    }
  }
  const passing = Number(assessment?.passing_score_percent || 70);
  const score = qs.length > 0 && autoGradable ? Math.round((correct / qs.length) * 100) : null;
  // Written answers require human evaluation. Never fabricate a pass.
  const status: AssessmentResult['status'] =
    score === null ? 'under_evaluation' : score >= passing ? 'passed' : 'not_passed';
  const now = new Date().toISOString();
  const { error: ue } = await admin
    .from('assessment_attempts')
    .update({ answers: safeAnswers, status, submitted_at: now, last_saved_at: now })
    .eq('id', attemptId)
    .eq('contributor_id', uid);
  if (ue) throw ue;

  const { data: result, error: re } = await admin
    .from('assessment_results')
    .upsert(
      {
        attempt_id: attemptId,
        assessment_id: attempt.assessment_id,
        contributor_id: uid,
        submission_reference: `AS-${attemptId.slice(0, 8).toUpperCase()}`,
        status,
        score_released: score !== null,
        official_outcome_label:
          score === null ? 'Awaiting evaluation' : status === 'passed' ? 'Passed' : 'Not passed',
        feedback: score === null ? 'Your written responses are awaiting review.' : `Server-calculated score: ${score}%`,
        retake_eligible: status === 'not_passed',
        next_recommended_action: score === null ? 'Wait for reviewer feedback.' : status === 'passed' ? 'View eligible opportunities.' : 'Review feedback before retaking.',
        evaluated_at: now,
      },
      { onConflict: 'attempt_id' },
    )
    .select('*')
    .single<Row>();
  if (re) throw re;

  await admin.from('notifications').insert({
    recipient_user_id: uid,
    category: 'assessment',
    title: 'Assessment submitted',
    summary: 'Your assessment submission was recorded.',
    detail: `Attempt ${attemptId} is now ${status.replace(/_/g, ' ')}.`,
    action_href: '/contributor/assessments',
  });

  const { data: full } = await admin
    .from('assessment_results')
    .select('*, assessments(title)')
    .eq('id', result.id)
    .single<Row>();
  return mapAssessmentResult(full || result);
}

function mapAssessmentResult(row: Row): AssessmentResult {
  const joined = row.assessments as Row | Row[] | undefined;
  const title = Array.isArray(joined) ? joined[0]?.title : joined?.title;
  return {
    attemptId: String(row.attempt_id),
    assessmentId: String(row.assessment_id),
    assessmentTitle: String(title || 'Assessment'),
    submissionReference: String(row.submission_reference),
    status: String(row.status) as AssessmentResult['status'],
    scoreReleased: Boolean(row.score_released),
    officialOutcomeLabel: String(row.official_outcome_label || ''),
    feedback: row.feedback ? String(row.feedback) : null,
    retakeEligible: Boolean(row.retake_eligible),
    nextRecommendedAction: String(row.next_recommended_action || ''),
    evaluatedAt: isoOrNull(row.evaluated_at),
  };
}

export async function listAssessmentResults(uid: string): Promise<AssessmentResult[]> {
  const { data, error } = await adminClient()
    .from('assessment_results')
    .select('*, assessments(title)')
    .eq('contributor_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapAssessmentResult);
}

// ---------------------------------------------------------------------------
// Opportunities: applications and saved
// ---------------------------------------------------------------------------

export async function listSavedOpportunityIds(uid: string): Promise<string[]> {
  const { data, error } = await adminClient()
    .from('saved_opportunities')
    .select('opportunity_id')
    .eq('contributor_id', uid);
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => String(r.opportunity_id));
}

export async function toggleSavedOpportunity(uid: string, opportunityId: string): Promise<string[]> {
  const admin = adminClient();
  const current = await listSavedOpportunityIds(uid);
  if (current.includes(opportunityId)) {
    const { error } = await admin
      .from('saved_opportunities')
      .delete()
      .eq('contributor_id', uid)
      .eq('opportunity_id', opportunityId);
    if (error) throw error;
  } else {
    const { error } = await admin
      .from('saved_opportunities')
      .insert({ contributor_id: uid, opportunity_id: opportunityId });
    if (error) throw error;
  }
  return listSavedOpportunityIds(uid);
}

export async function applyToOpportunity(
  uid: string,
  opportunityId: string,
  coverNote: string,
): Promise<{ id: string; opportunityId: string; status: string; createdAt: string }> {
  const admin = adminClient();
  const { data, error } = await admin
    .from('opportunity_applications')
    .insert({ opportunity_id: opportunityId, contributor_id: uid, cover_note: coverNote })
    .select('*')
    .single<Row>();
  if (error) {
    if (error.code === '23505') {
      const e = new Error('You already applied to this opportunity.');
      (e as Error & { status?: number }).status = 409;
      throw e;
    }
    throw error;
  }
  return {
    id: String(data.id),
    opportunityId: String(data.opportunity_id),
    status: String(data.status),
    createdAt: iso(data.created_at),
  };
}

export async function listOpportunityApplications(uid: string) {
  const { data, error } = await adminClient()
    .from('opportunity_applications')
    .select('*, opportunities(title, slug)')
    .eq('contributor_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => {
    const opp = r.opportunities as Row | Row[] | undefined;
    const joined = Array.isArray(opp) ? opp[0] : opp;
    return {
      id: String(r.id),
      opportunityId: String(r.opportunity_id),
      opportunityTitle: String(joined?.title || 'Opportunity'),
      opportunitySlug: String(joined?.slug || ''),
      status: String(r.status),
      coverNote: String(r.cover_note || ''),
      createdAt: iso(r.created_at),
    };
  });
}

// ---------------------------------------------------------------------------
// Contributor projects, tasks, submissions, time
// ---------------------------------------------------------------------------

function mapProject(row: Row, assignmentStatus: string): Project {
  return {
    id: String(row.id),
    title: String(row.title),
    category: String(row.workflow_type || 'AI workflow'),
    description: String(row.short_description || ''),
    requiredSkills: arr(row.required_skills),
    eligibilityRequirements: arr(row.rubric_criteria),
    countryRestrictions: arr(row.eligible_countries),
    compensationModel: String(row.compensation_model || 'task_based') as Project['compensationModel'],
    compensationRate: row.rate_amount === null || row.rate_amount === undefined ? null : Number(row.rate_amount),
    currency: String(row.currency || 'USD'),
    expectedDuration: row.end_date ? `${row.start_date || ''} to ${row.end_date}` : null,
    expectedTimeCommitment: row.expected_weekly_hours ? `${row.expected_weekly_hours} hours / week` : null,
    requiredAssessments: [],
    qualityExpectations: arr(row.rubric_criteria),
    instructions: [],
    termsSummary: 'Project work is governed by the organization terms and OppSift quality policy.',
    status: assignmentStatus as Project['status'],
  };
}

export async function listContributorProjects(uid: string): Promise<Project[]> {
  const admin = adminClient();
  const { data: assignments, error } = await admin
    .from('project_assignments')
    .select('*, company_projects(*)')
    .eq('contributor_id', uid)
    .not('status', 'in', '("withdrawn","not_selected")');
  if (error) throw error;
  return ((assignments || []) as Row[])
    .map((a) => {
      const p = a.company_projects as Row | Row[] | undefined;
      const row = Array.isArray(p) ? p[0] : p;
      return row ? mapProject(row, String(a.status)) : null;
    })
    .filter((p): p is Project => Boolean(p));
}

export async function getContributorProject(uid: string, projectId: string): Promise<Project | null> {
  const projects = await listContributorProjects(uid);
  return projects.find((p) => p.id === projectId) || null;
}

export async function listProjectInvitations(uid: string): Promise<ProjectInvitation[]> {
  const { data, error } = await adminClient()
    .from('project_invitations')
    .select('*, company_projects(title, organization_name)')
    .eq('contributor_id', uid)
    .order('sent_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => {
    const p = r.company_projects as Row | Row[] | undefined;
    const project = Array.isArray(p) ? p[0] : p;
    return {
      id: String(r.id),
      projectId: String(r.project_id),
      projectTitle: String(project?.title || 'Project'),
      organizationName: String(project?.organization_name || 'OppSift Company'),
      message: String(r.message || ''),
      invitedAt: iso(r.sent_at),
      expiresAt: null,
      emailDeliveryConfigured: false,
      status: r.status === 'sent'
        ? 'pending'
        : r.status === 'withdrawn'
          ? 'expired'
          : (String(r.status) as ProjectInvitation['status']),
    };
  });
}

export async function respondProjectInvitation(
  uid: string,
  invitationId: string,
  action: 'accept' | 'decline',
): Promise<ProjectInvitation> {
  const admin = adminClient();
  const { data: existing, error } = await admin
    .from('project_invitations')
    .select('id, contributor_id, status, project_id')
    .eq('id', invitationId)
    .maybeSingle<Row>();
  if (error) throw error;
  if (!existing || String(existing.contributor_id) !== uid) {
    throw Object.assign(new Error('Invitation not found.'), { status: 404, code: 'not_found' });
  }
  if (String(existing.status) !== 'sent') {
    throw Object.assign(new Error('This invitation is no longer pending.'), { status: 409, code: 'invalid_transition' });
  }
  const nextStatus = action === 'accept' ? 'accepted' : 'declined';
  const { error: ue } = await admin
    .from('project_invitations')
    .update({ status: nextStatus, responded_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', invitationId);
  if (ue) throw ue;
  const project = await getProjectById(String(existing.project_id));
  if (project) {
    const nowIso = new Date().toISOString();
    await admin.from('project_assignments').upsert(
      {
        project_id: existing.project_id,
        contributor_id: uid,
        status: action === 'accept' ? 'qualified' : 'withdrawn',
        accepted_at: action === 'accept' ? nowIso : null,
      },
      { onConflict: 'project_id,contributor_id' },
    );
    const invitationsForProject = await listProjectInvitations(uid);
    const invitation = invitationsForProject.find((i) => i.id === invitationId);
    await createOrganizationNotification(project.organizationId, {
      category: 'talent',
      title: action === 'accept' ? 'Invitation accepted' : 'Invitation declined',
      body: `A contributor ${nextStatus} the invitation to "${project.title}".`,
      href: '/company/invitations',
      eventKey: `invitation-response:${invitationId}:${nextStatus}`,
    });
    return invitationsForProject.find((i) => i.id === invitationId)!;
  }
  const invitations = await listProjectInvitations(uid);
  return invitations.find((i) => i.id === invitationId)!;
}

export async function cancelCompanyInvitation(
  orgId: string,
  invitationId: string,
): Promise<CompanyInvitationRecord> {
  const admin = adminClient();
  const { data: existing, error } = await admin
    .from('project_invitations')
    .select('*, company_projects!inner(title, organization_id)')
    .eq('id', invitationId)
    .maybeSingle<Row>();
  if (error) throw error;
  const p = existing?.company_projects as Row | Row[] | undefined;
  const project = Array.isArray(p) ? p[0] : p;
  if (!existing || !project || String(project.organization_id) !== orgId) {
    throw Object.assign(new Error('Invitation not found.'), { status: 404, code: 'not_found' });
  }
  if (String(existing.status) !== 'sent') {
    throw Object.assign(new Error('Only pending invitations can be cancelled.'), { status: 409, code: 'invalid_transition' });
  }
  const { error: ue } = await admin
    .from('project_invitations')
    .update({ status: 'withdrawn', updated_at: new Date().toISOString() })
    .eq('id', invitationId);
  if (ue) throw ue;
  const list = await listCompanyInvitations(orgId);
  return list.find((i) => i.id === invitationId)!;
}

export async function resendCompanyInvitation(
  orgId: string,
  invitationId: string,
): Promise<CompanyInvitationRecord> {
  const admin = adminClient();
  const { data: existing, error } = await admin
    .from('project_invitations')
    .select('*, company_projects!inner(title, organization_id)')
    .eq('id', invitationId)
    .maybeSingle<Row>();
  if (error) throw error;
  const p = existing?.company_projects as Row | Row[] | undefined;
  const project = Array.isArray(p) ? p[0] : p;
  if (!existing || !project || String(project.organization_id) !== orgId) {
    throw Object.assign(new Error('Invitation not found.'), { status: 404, code: 'not_found' });
  }
  if (String(existing.status) !== 'sent') {
    throw Object.assign(new Error('Only pending invitations can be resent.'), { status: 409, code: 'invalid_transition' });
  }
  const { error: ue } = await admin
    .from('project_invitations')
    .update({ sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', invitationId);
  if (ue) throw ue;
  const list = await listCompanyInvitations(orgId);
  return list.find((i) => i.id === invitationId)!;
}

export async function getCompanyContributorPortfolio(uid: string): Promise<ContributorPortfolio | null> {
  const { data: row, error } = await adminClient()
    .from('contributor_profiles')
    .select('user_id, full_name, visibility')
    .eq('user_id', uid)
    .in('visibility', ['public', 'unlisted'])
    .maybeSingle<Row>();
  if (error || !row) return null;
  return getPortfolio(uid, { displayName: String(row.full_name || 'OppSift Contributor'), email: '' });
}

export async function getProjectQualification(uid: string, projectId: string): Promise<ProjectQualification> {
  const admin = adminClient();
  const { data: assignment } = await admin
    .from('project_assignments')
    .select('*')
    .eq('project_id', projectId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  const { data: project } = await admin
    .from('company_projects')
    .select('assessment_required, identity_verification_required')
    .eq('id', projectId)
    .maybeSingle<Row>();
  const { data: training } = await admin
    .from('project_training_progress')
    .select('completed_at')
    .eq('project_id', projectId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  return {
    projectId,
    requiredAssessmentIds: [],
    identityVerificationRequired: Boolean(project?.identity_verification_required),
    trainingCompleted: Boolean(training?.completed_at),
    qualified: Boolean(assignment && ['qualified', 'active', 'completed'].includes(String(assignment.status))),
  };
}

export async function getProjectTraining(uid: string, projectId: string): Promise<ProjectTraining> {
  const { data } = await adminClient()
    .from('project_training_progress')
    .select('*')
    .eq('project_id', projectId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  return {
    projectId,
    completedStepIds: arr(data?.completed_step_ids),
    acknowledgementAccepted: Boolean(data?.acknowledgement_accepted),
    completedAt: isoOrNull(data?.completed_at),
    steps: [
      {
        id: 'project-brief',
        title: 'Project brief and quality rubric',
        summary: 'Read the project instructions, confidentiality terms and quality criteria.',
        body: 'Confirm you understand the task instructions, review criteria and escalation path before accepting work.',
      },
    ],
  };
}

export async function completeTrainingStep(
  uid: string,
  projectId: string,
  stepId: string,
): Promise<ProjectTraining> {
  const current = await getProjectTraining(uid, projectId);
  const ids = Array.from(new Set([...current.completedStepIds, stepId]));
  const { error } = await adminClient()
    .from('project_training_progress')
    .upsert(
      {
        project_id: projectId,
        contributor_id: uid,
        completed_step_ids: ids,
        acknowledgement_accepted: current.acknowledgementAccepted,
        completed_at: current.completedAt,
      },
      { onConflict: 'project_id,contributor_id' },
    );
  if (error) throw error;
  return getProjectTraining(uid, projectId);
}

export async function completeTraining(
  uid: string,
  projectId: string,
): Promise<ProjectTraining> {
  const current = await getProjectTraining(uid, projectId);
  const { error } = await adminClient()
    .from('project_training_progress')
    .upsert(
      {
        project_id: projectId,
        contributor_id: uid,
        completed_step_ids: Array.from(new Set([...current.completedStepIds, ...current.steps.map((s) => s.id)])),
        acknowledgement_accepted: true,
        completed_at: new Date().toISOString(),
      },
      { onConflict: 'project_id,contributor_id' },
    );
  if (error) throw error;
  await adminClient()
    .from('project_assignments')
    .update({ status: 'active', updated_at: new Date().toISOString() })
    .eq('project_id', projectId)
    .eq('contributor_id', uid)
    .in('status', ['qualified', 'training_required', 'invited', 'applied', 'under_review', 'qualification_required']);
  return getProjectTraining(uid, projectId);
}

export async function applyToProject(uid: string, projectId: string): Promise<Project> {
  const admin = adminClient();
  const { data: project, error } = await admin
    .from('company_projects')
    .select('*')
    .eq('id', projectId)
    .in('status', ['active', 'submitted', 'under_review'])
    .maybeSingle<Row>();
  if (error) throw error;
  if (!project) {
    const e = new Error('Project is not open for applications.');
    (e as Error & { status?: number }).status = 404;
    throw e;
  }
  const { data: existing } = await admin
    .from('project_assignments')
    .select('status')
    .eq('project_id', projectId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  if (existing) {
    if (existing.status === 'applied') {
      const e = new Error('You already applied to this project.');
      (e as Error & { status?: number }).status = 409;
      throw e;
    }
    if (!['invited', 'application_available'].includes(String(existing.status))) {
      const e = new Error('This project is not open for a new application.');
      (e as Error & { status?: number }).status = 409;
      throw e;
    }
  }
  const { error: ue } = await admin
    .from('project_assignments')
    .upsert(
      {
        project_id: projectId,
        contributor_id: uid,
        status: 'applied',
        accepted_at: new Date().toISOString(),
      },
      { onConflict: 'project_id,contributor_id' },
    );
  if (ue) throw ue;
  return mapProject(project, 'applied');
}

function mapTask(row: Row, project: Row | null, assignment: TaskAssignment | null): Task {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    projectTitle: String(project?.title || 'Project'),
    title: String(row.title),
    format: String(row.format || 'ai_response_evaluation') as Task['format'],
    instructions: arr(row.instructions),
    requiredSkills: arr(row.required_skills),
    compensationModel: String(row.compensation_model || 'task_based') as Task['compensationModel'],
    compensationRate: row.compensation_rate === null || row.compensation_rate === undefined ? null : Number(row.compensation_rate),
    currency: String(row.currency || 'USD'),
    qualityCriteria: arr(row.quality_criteria),
    estimatedMinutes: row.estimated_minutes === null || row.estimated_minutes === undefined ? null : Number(row.estimated_minutes),
    deadlineAt: isoOrNull(row.deadline_at),
    submissionExpectations: arr(row.submission_expectations),
    supportingMaterial: arr(row.supporting_material),
    isPracticeExercise: Boolean(row.is_practice_exercise),
    payload: obj(row.payload, {}),
  };
}

function mapAssignment(row: Row): TaskAssignment {
  return {
    taskId: String(row.task_id),
    contributorUid: String(row.contributor_id),
    status: String(row.status) as TaskAssignment['status'],
    acceptedAt: isoOrNull(row.accepted_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function listContributorTasks(uid: string): Promise<Array<{ task: Task; assignment: TaskAssignment }>> {
  const admin = adminClient();
  const { data: rows, error } = await admin
    .from('task_assignments')
    .select('*, tasks(*, company_projects(id,title))')
    .eq('contributor_id', uid)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return ((rows || []) as Row[])
    .map((r) => {
      const taskRow = r.tasks as Row | Row[] | undefined;
      const t = Array.isArray(taskRow) ? taskRow[0] : taskRow;
      if (!t) return null;
      const projectRow = t.company_projects as Row | Row[] | undefined;
      const p = Array.isArray(projectRow) ? projectRow[0] : projectRow;
      return { task: mapTask(t, p || null, null), assignment: mapAssignment(r) };
    })
    .filter((x): x is { task: Task; assignment: TaskAssignment } => Boolean(x));
}

export async function getContributorTask(
  uid: string,
  taskId: string,
): Promise<{ task: Task; assignment: TaskAssignment } | null> {
  const list = await listContributorTasks(uid);
  return list.find((x) => x.task.id === taskId) || null;
}

export async function acceptTask(uid: string, taskId: string): Promise<TaskAssignment> {
  const admin = adminClient();
  const { data: existing, error } = await admin
    .from('task_assignments')
    .select('*, tasks(id, title, status)')
    .eq('task_id', taskId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  if (error) throw error;
  if (!existing) {
    const e = new Error('Task assignment not found for this contributor.');
    (e as Error & { status?: number }).status = 404;
    throw e;
  }
  const task = existing.tasks as Row | Row[] | undefined;
  const taskRow = Array.isArray(task) ? task[0] : task;
  if (!taskRow || String(taskRow.status || '') !== 'published') {
    throw Object.assign(new Error('This task is no longer available to accept.'), { status: 409, code: 'invalid_transition' });
  }
  if (String(existing.status) === 'accepted') return mapAssignment(existing);
  if (String(existing.status) !== 'available') {
    throw Object.assign(new Error('This task assignment can no longer be accepted.'), { status: 409, code: 'invalid_transition' });
  }
  const { data, error: ue } = await admin
    .from('task_assignments')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('id', existing.id)
    .eq('contributor_id', uid)
    .eq('status', 'available')
    .select('*')
    .maybeSingle<Row>();
  if (ue) throw ue;
  if (!data) throw Object.assign(new Error('This task assignment can no longer be accepted.'), { status: 409, code: 'invalid_transition' });
  return mapAssignment(data);
}

function mapSubmission(row: Row): TaskSubmission {
  return {
    id: String(row.id),
    taskId: String(row.task_id),
    taskTitle: String(row.task_title || 'Task'),
    projectId: String(row.project_id),
    projectTitle: String(row.project_title || 'Project'),
    submissionReference: String(row.submission_reference),
    status: String(row.status) as TaskSubmission['status'],
    responsePayload: obj(row.response_payload, {}),
    reviewerFeedback: row.reviewer_feedback ? String(row.reviewer_feedback) : null,
    submittedAt: isoOrNull(row.submitted_at),
    updatedAt: iso(row.updated_at),
    isPracticeExercise: Boolean(row.is_practice_exercise),
  };
}

export async function listSubmissions(uid: string): Promise<TaskSubmission[]> {
  const { data, error } = await adminClient()
    .from('task_submissions')
    .select('*, tasks(title), company_projects(title)')
    .eq('contributor_id', uid)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => {
    const task = r.tasks as Row | Row[] | undefined;
    const project = r.company_projects as Row | Row[] | undefined;
    return mapSubmission({
      ...r,
      task_title: (Array.isArray(task) ? task[0]?.title : task?.title) || 'Task',
      project_title: (Array.isArray(project) ? project[0]?.title : project?.title) || 'Project',
    });
  });
}

export async function saveTaskSubmission(
  uid: string,
  taskId: string,
  payload: Record<string, unknown>,
  submit: boolean,
): Promise<TaskSubmission> {
  const admin = adminClient();
  const { data: assignment, error } = await admin
    .from('task_assignments')
    .select('*, tasks(id, title, project_id, status, is_practice_exercise, compensation_model, compensation_rate, currency, company_projects(id,title,organization_id))')
    .eq('task_id', taskId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  if (error) throw error;
  if (!assignment) {
    const e = new Error('Task is not assigned to this contributor.');
    (e as Error & { status?: number }).status = 403;
    throw e;
  }
  const task = assignment.tasks as Row | Row[] | undefined;
  const taskRow = Array.isArray(task) ? task[0] : task;
  const project = taskRow?.company_projects as Row | Row[] | undefined;
  const projectRow = Array.isArray(project) ? project[0] : project;
  if (!taskRow || !projectRow) throw new Error('Task data unavailable.');
  if (String(taskRow.status || '') === 'archived') {
    throw Object.assign(new Error('Archived tasks cannot receive work.'), { status: 409, code: 'invalid_transition' });
  }
  const assignmentStatus = String(assignment.status || 'available');
  if (assignmentStatus === 'available') {
    throw Object.assign(new Error('Accept this task before saving or submitting work.'), { status: 409, code: 'task_not_accepted' });
  }
  if (!['accepted', 'in_progress', 'revision_required'].includes(assignmentStatus)) {
    throw Object.assign(new Error('This submission is awaiting review or already approved and cannot be edited.'), { status: 409, code: 'invalid_transition' });
  }
  const { data: existing } = await admin
    .from('task_submissions')
    .select('*')
    .eq('task_id', taskId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  if (existing && !['draft', 'revision_required'].includes(String(existing.status))) {
    throw Object.assign(new Error('This submission is awaiting review or already approved and cannot be edited.'), { status: 409, code: 'invalid_transition' });
  }
  const now = new Date().toISOString();
  const status = submit ? 'submitted' : 'draft';
  const reference = String(existing?.submission_reference || `SUB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`);
  const submissionFields = {
    task_id: taskId,
    project_id: projectRow.id,
    contributor_id: uid,
    submission_reference: reference,
    status,
    response_payload: payload,
    submitted_at: submit ? now : null,
    is_practice_exercise: Boolean(taskRow.is_practice_exercise),
  };
  const submissionQuery = existing
    ? admin.from('task_submissions').update(submissionFields).eq('id', existing.id)
    : admin.from('task_submissions').insert(submissionFields);
  const { data, error: se } = await submissionQuery.select('*').single<Row>();
  if (se) throw se;
  if (!submit && assignmentStatus === 'accepted') {
    await admin
      .from('task_assignments')
      .update({ status: 'in_progress' })
      .eq('task_id', taskId)
      .eq('contributor_id', uid);
  }
  if (submit) {
    // Link any uploaded deliverable files for this task to the submission version.
    await admin
      .from('file_records')
      .update({ submission_id: data.id, updated_at: now })
      .eq('task_id', taskId)
      .eq('owner_uid', uid)
      .is('submission_id', null);
    await admin
      .from('task_assignments')
      .update({ status: 'awaiting_review' })
      .eq('task_id', taskId)
      .eq('contributor_id', uid);
    const { data: contributorRow } = await admin
      .from('app_users')
      .select('display_name')
      .eq('id', uid)
      .maybeSingle<Row>();
    const contributorName = String(contributorRow?.display_name || 'Contributor');
    const excerpt = JSON.stringify(payload).slice(0, 500);
    const { data: existingReview, error: reviewLookupError } = await admin
      .from('qa_reviews')
      .select('id')
      .eq('submission_id', data.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<Row>();
    if (reviewLookupError) throw reviewLookupError;
    if (existingReview) {
      const { error: reviewUpdateError } = await admin
        .from('qa_reviews')
        .update({
          project_title: String(projectRow.title),
          task_title: String(taskRow.title),
          submission_reference: reference,
          contributor_name: contributorName,
          status: 'pending_review',
          reviewer_id: null,
          reviewer_notes: '',
          rubric_scores: {},
          response_excerpt: excerpt,
        })
        .eq('id', existingReview.id);
      if (reviewUpdateError) throw reviewUpdateError;
    } else {
      const { error: reviewInsertError } = await admin.from('qa_reviews').insert({
        project_id: projectRow.id,
        submission_id: data.id,
        project_title: String(projectRow.title),
        task_title: String(taskRow.title),
        submission_reference: reference,
        contributor_id: uid,
        contributor_name: contributorName,
        status: 'pending_review',
        response_excerpt: excerpt,
      });
      if (reviewInsertError) throw reviewInsertError;
    }
    await admin.from('notifications').insert({
      recipient_user_id: uid,
      category: 'task',
      title: 'Task submitted',
      summary: `Submission ${reference} is awaiting review.`,
      detail: `Your submission for ${taskRow.title} was recorded.`,
      action_href: '/contributor/submissions',
    });
    if (projectRow.organization_id) {
      await createOrganizationNotification(String(projectRow.organization_id), {
        category: 'quality',
        title: 'New deliverable submitted',
        body: `A contributor submitted "${String(taskRow.title)}" for review.`,
        href: '/company/quality',
        eventKey: `submission:${String(data.id)}`,
      });
    }
  }
  return mapSubmission({
    ...data,
    task_title: taskRow.title,
    project_title: projectRow.title,
  });
}

function mapTimeSession(row: Row): TimeSession {
  const project = row.company_projects as Row | Row[] | undefined;
  const p = Array.isArray(project) ? project[0] : project;
  const task = row.tasks as Row | Row[] | undefined;
  const t = Array.isArray(task) ? task[0] : task;
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    projectTitle: String(p?.title || 'Project'),
    taskId: row.task_id ? String(row.task_id) : null,
    taskTitle: t?.title ? String(t.title) : null,
    compensationModel: String(row.compensation_model || 'hourly') as TimeSession['compensationModel'],
    state: String(row.state) as TimeSession['state'],
    startedAt: isoOrNull(row.started_at),
    endedAt: isoOrNull(row.ended_at),
    activeSeconds: Number(row.active_seconds || 0),
    approvedSeconds: row.approved_seconds === null || row.approved_seconds === undefined ? null : Number(row.approved_seconds),
    events: Array.isArray(row.events) ? (row.events as TimeEvent[]) : [],
    isPracticePreview: Boolean(row.is_practice_preview),
    ruleNotice: 'Time records are reviewed by the project team before approval.',
  };
}

export async function listTimeSessions(uid: string): Promise<TimeSession[]> {
  const { data, error } = await adminClient()
    .from('time_sessions')
    .select('*, company_projects(title), tasks(title)')
    .eq('contributor_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapTimeSession);
}

export async function startTimeSession(
  uid: string,
  projectId: string,
  taskId: string | null,
): Promise<TimeSession> {
  const admin = adminClient();
  const { data: assignment } = await admin
    .from('project_assignments')
    .select('status')
    .eq('project_id', projectId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  if (!assignment || !['qualified', 'active'].includes(String(assignment.status))) {
    const e = new Error('You must be qualified for this project to record time.');
    (e as Error & { status?: number }).status = 403;
    throw e;
  }
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from('time_sessions')
    .insert({
      contributor_id: uid,
      project_id: projectId,
      task_id: taskId || null,
      compensation_model: 'hourly',
      state: 'running',
      started_at: now,
      active_seconds: 0,
      events: [{ id: crypto.randomUUID(), sessionId: '', eventType: 'started', clientTimestamp: now, serverRecordedAt: now }],
    })
    .select('*, company_projects(title), tasks(title)')
    .single<Row>();
  if (error) throw error;
  return mapTimeSession(data);
}

export async function updateTimeSession(
  uid: string,
  sessionId: string,
  action: 'pause' | 'resume' | 'end' | 'submit',
): Promise<TimeSession> {
  const admin = adminClient();
  const { data: row, error } = await admin
    .from('time_sessions')
    .select('*')
    .eq('id', sessionId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  if (error) throw error;
  if (!row) {
    const e = new Error('Time session not found.');
    (e as Error & { status?: number }).status = 404;
    throw e;
  }
  const state = String(row.state);
  if (['submitted', 'awaiting_approval', 'approved'].includes(state)) {
    const e = new Error('This time record can no longer be changed.');
    (e as Error & { status?: number }).status = 409;
    throw e;
  }
  const now = new Date().toISOString();
  let nextState = state;
  if (action === 'pause') nextState = 'paused';
  if (action === 'resume') nextState = 'running';
  if (action === 'end') nextState = 'submitted';
  if (action === 'submit') nextState = 'awaiting_approval';
  const events = Array.isArray(row.events) ? [...(row.events as Row[])] : [];
  events.push({
    id: crypto.randomUUID(),
    sessionId,
    eventType: action === 'end' || action === 'submit' ? 'submitted' : action === 'resume' ? 'resumed' : 'paused',
    clientTimestamp: now,
    serverRecordedAt: now,
  });
  let elapsed = Number(row.active_seconds || 0);
  if (row.updated_at && state === 'running') {
    elapsed += Math.max(0, Math.floor((Date.now() - new Date(String(row.updated_at)).getTime()) / 1000));
  }
  const { data, error: ue } = await admin
    .from('time_sessions')
    .update({
      state: nextState,
      ended_at: action === 'end' || action === 'submit' ? now : null,
      active_seconds: elapsed,
      events,
    })
    .eq('id', sessionId)
    .eq('contributor_id', uid)
    .select('*, company_projects(title), tasks(title)')
    .single<Row>();
  if (ue) throw ue;
  if (action === 'end' || action === 'submit') {
    const project = data.company_projects as Row | Row[] | undefined;
    const p = Array.isArray(project) ? project[0] : project;
    const { data: projectRow } = await admin
      .from('company_projects')
      .select('rate_amount, currency')
      .eq('id', data.project_id)
      .maybeSingle<Row>();
    const amount = Number(projectRow?.rate_amount || 0) * (elapsed / 3600);
    if (amount > 0) {
      await admin.from('earnings').insert({
        contributor_id: uid,
        project_id: data.project_id,
        source_type: 'time_session',
        source_reference_id: sessionId,
        compensation_type: 'hourly',
        amount: Number(amount.toFixed(2)),
        currency: String(projectRow?.currency || 'USD'),
        status: 'under_review',
      });
    }
    await admin.from('notifications').insert({
      recipient_user_id: uid,
      category: 'time_earnings',
      title: 'Time record submitted',
      summary: `Time record for ${p?.title || 'project'} is awaiting approval.`,
      detail: 'A project reviewer must approve the time record. Self-approval is not allowed.',
      action_href: '/contributor/time',
    });
  }
  return mapTimeSession(data);
}

export async function listEarnings(uid: string): Promise<EarningEntry[]> {
  const { data, error } = await adminClient()
    .from('earnings')
    .select('*, company_projects(title)')
    .eq('contributor_id', uid)
    .order('recorded_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => {
    const p = r.company_projects as Row | Row[] | undefined;
    const project = Array.isArray(p) ? p[0] : p;
    return {
      id: String(r.id),
      projectId: String(r.project_id),
      projectTitle: String(project?.title || 'Project'),
      sourceType: String(r.source_type) as EarningEntry['sourceType'],
      sourceReferenceId: String(r.source_reference_id || ''),
      compensationType: String(r.compensation_type) as EarningEntry['compensationType'],
      amount: Number(r.amount || 0),
      currency: String(r.currency || 'USD'),
      status: String(r.status) as EarningEntry['status'],
      recordedAt: iso(r.recorded_at),
      paymentReference: r.payment_reference ? String(r.payment_reference) : null,
    };
  });
}

export function summarizeEarnings(entries: EarningEntry[]): EarningsSummary {
  const summary: EarningsSummary = {
    currency: entries[0]?.currency || 'USD',
    estimated: 0,
    submitted: 0,
    underReview: 0,
    approved: 0,
    payable: 0,
    paid: 0,
    adjustments: 0,
  };
  for (const e of entries) {
    if (e.status === 'estimated') summary.estimated += e.amount;
    if (e.status === 'submitted') summary.submitted += e.amount;
    if (e.status === 'under_review') summary.underReview += e.amount;
    if (e.status === 'approved') summary.approved += e.amount;
    if (e.status === 'payable') summary.payable += e.amount;
    if (e.status === 'paid') summary.paid += e.amount;
    if (e.status === 'adjustment') summary.adjustments += e.amount;
  }
  return summary;
}

export async function listPayouts(uid: string): Promise<PayoutRecord[]> {
  const { data, error } = await adminClient()
    .from('payouts')
    .select('*')
    .eq('contributor_id', uid)
    .order('initiated_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => ({
    id: String(r.id),
    reference: String(r.reference),
    amount: Number(r.amount || 0),
    currency: String(r.currency || 'USD'),
    status: String(r.status) as PayoutRecord['status'],
    methodSummary: String(r.method_summary || ''),
    initiatedAt: iso(r.initiated_at),
    settledAt: isoOrNull(r.settled_at),
    statusNote: r.status_note ? String(r.status_note) : null,
  }));
}

// ---------------------------------------------------------------------------
// Notifications, support, preferences
// ---------------------------------------------------------------------------

export async function listNotifications(uid: string): Promise<NotificationItem[]> {
  const { data, error } = await adminClient()
    .from('notifications')
    .select('*')
    .eq('recipient_user_id', uid)
    .is('superseded_at', null)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => ({
    id: String(r.id),
    category: String(r.category || 'security') as NotificationItem['category'],
    title: String(r.title),
    summary: String(r.summary || ''),
    detail: String(r.detail || ''),
    actionHref: r.action_href ? String(r.action_href) : undefined,
    read: Boolean(r.read),
    createdAt: iso(r.created_at),
  }));
}

export async function markNotificationRead(uid: string, id?: string): Promise<NotificationItem[]> {
  const admin = adminClient();
  // Superseded duplicates are not part of the user view.
  let query = admin
    .from('notifications')
    .update({ read: true })
    .eq('recipient_user_id', uid)
    .is('superseded_at', null);
  if (id) query = query.eq('id', id);
  const { error } = await query;
  if (error) throw error;
  return listNotifications(uid);
}

/** Administrative history: includes superseded duplicates, newest first. */
export async function listNotificationsForAdmin(userId?: string): Promise<Array<Record<string, unknown>>> {
  let query = adminClient()
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (userId) query = query.eq('recipient_user_id', userId);
  const { data, error } = await query;
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => ({
    id: String(r.id),
    recipientUserId: r.recipient_user_id ? String(r.recipient_user_id) : null,
    category: String(r.category || ''),
    title: String(r.title || ''),
    summary: String(r.summary || ''),
    read: Boolean(r.read),
    createdAt: iso(r.created_at),
    eventKey: r.event_key ? String(r.event_key) : null,
    supersededAt: isoOrNull(r.superseded_at),
    supersededBy: r.superseded_by ? String(r.superseded_by) : null,
    supersededReason: r.superseded_reason ? String(r.superseded_reason) : null,
  }));
}

export async function listSupportTickets(uid: string): Promise<SupportTicket[]> {
  const { data, error } = await adminClient()
    .from('support_tickets')
    .select('*')
    .eq('contributor_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapSupportTicket);
}

function mapSupportTicket(r: Row): SupportTicket {
  return {
    id: String(r.id),
    referenceNumber: String(r.reference_number),
    subject: String(r.subject),
    category: String(r.category || 'general') as SupportTicket['category'],
    description: String(r.description || ''),
    status: String(r.status) as SupportTicket['status'],
    attachmentNames: arr(r.attachment_names),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    responses: Array.isArray(r.responses) ? (r.responses as SupportTicket['responses']) : [],
  };
}

export async function createSupportTicket(
  uid: string,
  input: {
    subject: string;
    category: SupportTicket['category'];
    description: string;
    attachmentNames: string[];
  },
): Promise<SupportTicket> {
  const { data, error } = await adminClient()
    .from('support_tickets')
    .insert({
      contributor_id: uid,
      reference_number: `SUP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      subject: input.subject,
      category: input.category,
      description: input.description,
      status: 'submitted',
      attachment_names: input.attachmentNames,
      responses: [],
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  return mapSupportTicket(data);
}

export async function addSupportReply(
  uid: string,
  ticketId: string,
  author: string,
  body: string,
): Promise<SupportTicket> {
  const admin = adminClient();
  const { data: ticket, error } = await admin
    .from('support_tickets')
    .select('*')
    .eq('id', ticketId)
    .eq('contributor_id', uid)
    .maybeSingle<Row>();
  if (error) throw error;
  if (!ticket) {
    const e = new Error('Support ticket not found.');
    (e as Error & { status?: number }).status = 404;
    throw e;
  }
  const responses = Array.isArray(ticket.responses) ? [...(ticket.responses as Row[])] : [];
  responses.push({ id: crypto.randomUUID(), author, body, createdAt: new Date().toISOString() });
  const { data, error: ue } = await admin
    .from('support_tickets')
    .update({ responses, status: ticket.status === 'resolved' ? 'resolved' : 'in_review' })
    .eq('id', ticketId)
    .eq('contributor_id', uid)
    .select('*')
    .single<Row>();
  if (ue) throw ue;
  return mapSupportTicket(data);
}

export async function listAllSupportTickets(uidDisplay: (id: string) => string = () => 'Contributor') {
  const { data, error } = await adminClient()
    .from('support_tickets')
    .select('*, app_users(display_name)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => {
    const u = r.app_users as Row | Row[] | undefined;
    const user = Array.isArray(u) ? u[0] : u;
    return {
      ...mapSupportTicket(r),
      contributorUid: String(r.contributor_id),
      contributorName: String(user?.display_name || uidDisplay(String(r.contributor_id))),
    };
  });
}

export async function addAdminSupportReply(ticketId: string, author: string, body: string) {
  const admin = adminClient();
  const { data: ticket, error } = await admin
    .from('support_tickets')
    .select('*')
    .eq('id', ticketId)
    .maybeSingle<Row>();
  if (error) throw error;
  if (!ticket) throw Object.assign(new Error('Support ticket not found.'), { status: 404 });
  const responses = Array.isArray(ticket.responses) ? [...(ticket.responses as Row[])] : [];
  const responseId = crypto.randomUUID();
  responses.push({ id: responseId, author, body, createdAt: new Date().toISOString() });
  const { data, error: ue } = await admin
    .from('support_tickets')
    .update({ responses, status: ticket.status === 'resolved' ? 'resolved' : 'in_review' })
    .eq('id', ticketId)
    .select('*')
    .single<Row>();
  if (ue) throw ue;
  if (ticket.organization_id) {
    await createOrganizationNotification(String(ticket.organization_id), {
      category: 'system',
      title: 'Support reply received',
      body: `OppSift Support replied to ticket ${String(ticket.reference_number)}: ${body.slice(0, 160)}`,
      href: '/company/support',
      eventKey: `support-reply:${ticketId}:${responseId}`,
    });
  }
  return mapSupportTicket(data);
}

export async function getAdminFinance() {
  const admin = adminClient();
  const [{ data: earnings }, { data: payouts }, { data: invoices }] = await Promise.all([
    admin
      .from('earnings')
      .select('*, app_users(display_name), company_projects(title)')
      .order('recorded_at', { ascending: false })
      .limit(200),
    admin
      .from('payouts')
      .select('*, app_users(display_name)')
      .order('initiated_at', { ascending: false })
      .limit(200),
    admin
      .from('invoices')
      .select('*, organizations(name)')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);
  const eRows = ((earnings || []) as Row[]).map((r) => {
    const u = r.app_users as Row | Row[] | undefined;
    const user = Array.isArray(u) ? u[0] : u;
    const p = r.company_projects as Row | Row[] | undefined;
    const project = Array.isArray(p) ? p[0] : p;
    return {
      id: String(r.id),
      contributorUid: String(r.contributor_id),
      contributorName: String(user?.display_name || 'Contributor'),
      projectId: String(r.project_id),
      projectTitle: String(project?.title || 'Project'),
      sourceType: String(r.source_type),
      amount: Number(r.amount || 0),
      currency: String(r.currency || 'USD'),
      status: String(r.status),
      recordedAt: iso(r.recorded_at),
    };
  });
  const pRows = ((payouts || []) as Row[]).map((r) => {
    const u = r.app_users as Row | Row[] | undefined;
    const user = Array.isArray(u) ? u[0] : u;
    return {
      id: String(r.id),
      contributorUid: String(r.contributor_id),
      contributorName: String(user?.display_name || 'Contributor'),
      reference: String(r.reference),
      amount: Number(r.amount || 0),
      currency: String(r.currency || 'USD'),
      status: String(r.status),
      methodSummary: String(r.method_summary || ''),
      initiatedAt: iso(r.initiated_at),
      settledAt: isoOrNull(r.settled_at),
    };
  });
  const iRows = ((invoices || []) as Row[]).map((r) => {
    const o = r.organizations as Row | Row[] | undefined;
    const org = Array.isArray(o) ? o[0] : o;
    return {
      id: String(r.id),
      organizationId: String(r.organization_id),
      organizationName: String(org?.name || 'Organization'),
      invoiceNumber: String(r.invoice_number),
      periodLabel: String(r.period_label || ''),
      amount: Number(r.amount || 0),
      currency: String(r.currency || 'USD'),
      status: String(r.status),
      issuedAt: isoOrNull(r.issued_at),
      dueDate: r.due_date ? String(r.due_date) : null,
    };
  });
  const sum = (statuses: string[]) =>
    eRows.filter((e) => statuses.includes(e.status)).reduce((acc, e) => acc + e.amount, 0);
  return {
    earnings: eRows,
    payouts: pRows,
    invoices: iRows,
    summary: {
      currency: eRows[0]?.currency || 'USD',
      pendingReview: sum(['submitted', 'under_review']),
      approved: sum(['approved']),
      payable: sum(['payable']),
      paid: sum(['paid']),
      paidOut: pRows.filter((p) => p.status === 'paid').reduce((acc, p) => acc + p.amount, 0),
      invoiceTotal: iRows.reduce((acc, i) => acc + i.amount, 0),
      paymentProviderConfigured: false,
    },
  };
}

export async function getPreferences(uid: string): Promise<ContributorPreference> {
  const { data, error } = await adminClient()
    .from('contributor_preferences')
    .select('*')
    .eq('user_id', uid)
    .maybeSingle<Row>();
  if (error) throw error;
  return {
    preferredLanguage: String(data?.preferred_language || 'English'),
    timezone: String(data?.timezone || 'UTC'),
    countryCode: String(data?.country_code || ''),
    notifications: obj(data?.notifications, {
      emailUpdates: true,
      platformAlerts: true,
      assessmentUpdates: true,
      projectUpdates: true,
      paymentUpdates: true,
    }),
    privacy: obj(data?.privacy, {
      profileMatchingConsent: false,
      dataExportRequestedAt: null,
      accountDeletionRequestedAt: null,
    }),
  };
}

export async function updatePreferences(
  uid: string,
  patch: Partial<ContributorPreference>,
): Promise<ContributorPreference> {
  const current = await getPreferences(uid);
  const merged = { ...current, ...patch };
  const { error } = await adminClient()
    .from('contributor_preferences')
    .upsert(
      {
        user_id: uid,
        preferred_language: merged.preferredLanguage,
        timezone: merged.timezone,
        country_code: merged.countryCode,
        notifications: merged.notifications,
        privacy: merged.privacy,
      },
      { onConflict: 'user_id' },
    );
  if (error) throw error;
  return getPreferences(uid);
}

// ---------------------------------------------------------------------------
// Company: organization, members, invitations, projects
// ---------------------------------------------------------------------------

export function mapOrganization(row: Row): CompanyOrganization {
  return {
    id: String(row.id),
    name: String(row.name),
    legalEntityName: String(row.legal_entity_name || ''),
    industry: String(row.industry || ''),
    website: String(row.website || ''),
    country: String(row.country || ''),
    timezone: String(row.timezone || 'UTC'),
    billingCurrency: String(row.billing_currency || 'USD'),
    billingContactEmail: String(row.billing_contact_email || ''),
    primaryRepresentative: String(row.primary_representative || ''),
    verificationStatus: String(row.verification_status || 'unverified') as CompanyOrganization['verificationStatus'],
    organizationStatus: String(row.status || 'active') as 'active' | 'suspended',
    status: String(row.status || 'active') as 'active' | 'suspended',
    onboardingCompleted: Boolean(row.onboarding_completed),
    onboardingStep: Number(row.onboarding_step || 1),
    projectGoals: arr(row.project_goals),
    domainFocus: arr(row.domain_focus),
    preferredWorkforceSize: String(row.preferred_workforce_size || ''),
    securityNotes: String(row.security_notes || ''),
    confidentialityAccepted: Boolean(row.confidentiality_accepted),
    settings: row.settings && typeof row.settings === 'object' ? (row.settings as Record<string, unknown>) : {},
    billingSettings: row.billing_settings && typeof row.billing_settings === 'object' ? (row.billing_settings as Record<string, unknown>) : {},
    isPreviewRecord: false,
    updatedAt: iso(row.updated_at),
  };
}

export function mapMembership(row: Row): OrganizationMember {
  return {
    id: String(row.id),
    uid: String(row.user_id),
    fullName: String((row.app_users as Row | undefined)?.display_name || ''),
    email: String((row.app_users as Row | undefined)?.email || ''),
    role: String(row.role) as OrganizationMember['role'],
    status: String(row.status) as OrganizationMember['status'],
    joinedAt: iso(row.joined_at),
  };
}

export function mapTeamInvitation(row: Row): CompanyTeamInvitation {
  return {
    id: String(row.id),
    email: String(row.email),
    role: String(row.role) as CompanyTeamInvitation['role'],
    invitedBy: String(row.inviter_name || ''),
    status: String(row.status || 'pending') as CompanyTeamInvitation['status'],
    createdAt: iso(row.created_at),
  };
}

export async function provisionCompany(
  uid: string,
  email: string,
  displayName: string,
  input: { organizationName: string; country: string },
): Promise<{ organization: CompanyOrganization; member: OrganizationMember }> {
  const admin = adminClient();
  const { data: memberships, error: me } = await admin
    .from('organization_members')
    .select('id, organization_id, status, organizations(id)')
    .eq('user_id', uid)
    .eq('status', 'active');
  if (me) throw me;
  if (memberships && memberships.length > 0) {
    const existing = memberships[0] as Row;
    const org = existing.organizations as Row | Row[] | undefined;
    const orgRow = Array.isArray(org) ? org[0] : org;
    const { data: orgFull } = await admin
      .from('organizations')
      .select('*')
      .eq('id', String(existing.organization_id))
      .single<Row>();
    if (orgFull) {
      return {
        organization: mapOrganization(orgFull),
        member: {
          id: String(existing.id),
          uid,
          fullName: displayName,
          email,
          role: 'owner',
          status: 'active',
          joinedAt: new Date().toISOString(),
        },
      };
    }
  }

  const { data: org, error: oe } = await admin
    .from('organizations')
    .insert({
      name: input.organizationName.trim(),
      legal_entity_name: input.organizationName.trim(),
      country: input.country || '',
      billing_contact_email: email,
      primary_representative: displayName,
    })
    .select('*')
    .single<Row>();
  if (oe) throw oe;
  const { error: ue } = await admin
    .from('app_users')
    .update({ account_type: 'company', country_code: input.country || '' })
    .eq('id', uid);
  if (ue) throw ue;
  const { data: member, error: me2 } = await admin
    .from('organization_members')
    .insert({ organization_id: org.id, user_id: uid, role: 'owner', status: 'active' })
    .select('*')
    .single<Row>();
  if (me2) throw me2;
  await admin.from('notifications').insert({
    recipient_organization_id: org.id,
    category: 'system',
    title: 'Complete Organization Onboarding',
    summary: 'Finish the company onboarding checklist before submitting live project requests.',
    detail: 'Your organization workspace is ready.',
    action_href: '/company/onboarding',
  });
  return {
    organization: mapOrganization(org),
    member: mapMembership({ ...member, app_users: { display_name: displayName, email } }),
  };
}

export async function getOrganizationBundle(orgId: string) {
  const admin = adminClient();
  const { data: org, error } = await admin.from('organizations').select('*').eq('id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!org) return null;
  const { data: members } = await admin
    .from('organization_members')
    .select('*, app_users(display_name,email)')
    .eq('organization_id', orgId)
    .order('joined_at');
  const { data: invitations } = await admin
    .from('organization_invitations')
    .select('*, app_users!organization_invitations_invited_by_fkey(display_name)')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });
  return {
    organization: mapOrganization(org),
    members: ((members || []) as Row[]).map((m) => mapMembership({
      ...m,
      app_users: Array.isArray(m.app_users) ? m.app_users[0] : m.app_users,
    })),
    invitations: ((invitations || []) as Row[]).map((i) => {
      const u = i.app_users as Row | Row[] | undefined;
      const inviter = Array.isArray(u) ? u[0] : u;
      return mapTeamInvitation({ ...i, inviter_name: inviter?.display_name || '' });
    }),
  };
}

export async function updateOrganization(
  orgId: string,
  patch: Record<string, unknown>,
  audit?: { actorId: string; actorEmail: string; actorRole: string; requestId?: string },
): Promise<CompanyOrganization> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('organizations').select('*').eq('id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw Object.assign(new Error('Organization not found.'), { status: 404 });
  const update: Row = { updated_at: new Date().toISOString() };
  const map: Record<string, string> = {
    verificationStatus: 'verification_status',
    name: 'name',
    legalEntityName: 'legal_entity_name',
    industry: 'industry',
    website: 'website',
    country: 'country',
    timezone: 'timezone',
    billingCurrency: 'billing_currency',
    billingContactEmail: 'billing_contact_email',
    primaryRepresentative: 'primary_representative',
    onboardingStep: 'onboarding_step',
    onboardingCompleted: 'onboarding_completed',
    projectGoals: 'project_goals',
    domainFocus: 'domain_focus',
    preferredWorkforceSize: 'preferred_workforce_size',
    securityNotes: 'security_notes',
    confidentialityAccepted: 'confidentiality_accepted',
  };
  for (const [key, col] of Object.entries(map)) {
    if (patch[key] !== undefined) update[col] = patch[key];
  }
  if (update.onboarding_completed === true && existing.verification_status === 'unverified') {
    update.verification_status = 'pending_review';
  }
  if (audit) {
    const idPatch = Object.fromEntries(Object.entries(update).filter(([key]) => key !== 'updated_at'));
    if (Object.keys(idPatch).length === 0) throw Object.assign(new Error('No auditable organization changes supplied.'), { status: 400 });
    await applyAuditedMutation(
      admin,
      [{ op: 'update', table: 'organizations', id: orgId, patch: idPatch, where: { verification_status: String(existing.verification_status || 'unverified') } }],
      {
        actor_id: audit.actorId,
        actor_email: audit.actorEmail,
        actor_role: audit.actorRole,
        action: 'admin_company_status_updated',
        target_type: 'organization',
        target_id: orgId,
        summary: `Set organization "${String(update.name ?? existing.name)}" verificationStatus to ${String(update.verification_status ?? existing.verification_status)}`,
        request_id: audit.requestId,
        metadata: { organizationId: orgId, verificationStatus: String(update.verification_status ?? existing.verification_status) },
      },
    );
    const { data, error: re } = await admin.from('organizations').select('*').eq('id', orgId).single<Row>();
    if (re) throw re;
    return mapOrganization(data);
  }
  const { data, error: ue } = await admin
    .from('organizations')
    .update(update)
    .eq('id', orgId)
    .select('*')
    .single<Row>();
  if (ue) throw ue;
  return mapOrganization(data);
}

export async function createTeamInvitation(
  orgId: string,
  invitedBy: string,
  email: string,
  role: string,
): Promise<CompanyTeamInvitation> {
  const { data, error } = await adminClient()
    .from('organization_invitations')
    .insert({ organization_id: orgId, email, role, invited_by: invitedBy, status: 'pending' })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await createOrganizationNotification(orgId, {
    category: 'system',
    title: 'Team invitation sent',
    body: `A team invitation was sent to ${email} as ${role.replace(/_/g, ' ')}.`,
    href: '/company/team',
    eventKey: `team-invitation:${String(data.id)}`,
  });
  const { data: inviter } = await adminClient()
    .from('app_users')
    .select('display_name')
    .eq('id', invitedBy)
    .maybeSingle<Row>();
  return mapTeamInvitation({ ...data, inviter_name: inviter?.display_name || '' });
}

export function mapProjectRow(row: Row): CompanyProject {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    organizationName: String(row.organization_name || ''),
    title: String(row.title),
    shortDescription: String(row.short_description || ''),
    workflowType: String(row.workflow_type || 'Response evaluation') as CompanyProject['workflowType'],
    domains: arr(row.domains),
    requiredSkills: arr(row.required_skills),
    requiredLanguages: arr(row.required_languages),
    eligibleCountries: arr(row.eligible_countries),
    experienceLevel: String(row.experience_level || 'intermediate') as CompanyProject['experienceLevel'],
    identityVerificationRequired: Boolean(row.identity_verification_required),
    linkedInVerificationRequired: Boolean(row.linkedin_verification_required),
    assessmentRequired: Boolean(row.assessment_required),
    dataTypes: arr(row.data_types),
    datasetId: row.dataset_id ? String(row.dataset_id) : null,
    targetContributorCount: Number(row.target_contributor_count || 0),
    visibility: String(row.visibility || 'invite_only') as CompanyProject['visibility'],
    startDate: String(row.start_date || ''),
    endDate: String(row.end_date || ''),
    expectedWeeklyHours: Number(row.expected_weekly_hours || 0),
    milestones: Array.isArray(row.milestones) ? (row.milestones as CompanyProject['milestones']) : [],
    compensationModel: String(row.compensation_model || 'task_based') as CompanyProject['compensationModel'],
    rateAmount: row.rate_amount === null || row.rate_amount === undefined ? null : Number(row.rate_amount),
    currency: String(row.currency || 'USD'),
    estimatedTaskCount: Number(row.estimated_task_count || 0),
    estimatedHoursTotal: Number(row.estimated_hours_total || 0),
    calculatedBudgetCap: row.calculated_budget_cap === null || row.calculated_budget_cap === undefined ? null : Number(row.calculated_budget_cap),
    qualityMode: String(row.quality_mode || 'single_review') as CompanyProject['qualityMode'],
    samplingPercentage: Number(row.sampling_percentage || 25),
    rubricCriteria: arr(row.rubric_criteria),
    confidentialityAgreed: Boolean(row.confidentiality_agreed),
    ipTermsAgreed: Boolean(row.ip_terms_agreed),
    status: String(row.status || 'draft') as CompanyProject['status'],
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    isPreviewRecord: false,
  };
}

export async function listOrganizationProjects(orgId: string): Promise<CompanyProject[]> {
  const { data, error } = await adminClient()
    .from('company_projects')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapProjectRow);
}

export async function getProjectById(id: string): Promise<CompanyProject | null> {
  const { data, error } = await adminClient().from('company_projects').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  return data ? mapProjectRow(data) : null;
}

export async function getUserEmail(uid: string): Promise<string | null> {
  const { data, error } = await adminClient()
    .from('app_users')
    .select('email')
    .eq('id', uid)
    .maybeSingle<Row>();
  if (error) return null;
  const email = data?.email;
  return typeof email === 'string' && email.trim() ? email.trim() : null;
}

export async function createCompanyProject(
  orgId: string,
  uid: string,
  data: Record<string, unknown>,
): Promise<CompanyProject> {
  const admin = adminClient();
  const { data: org, error } = await admin.from('organizations').select('name').eq('id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!org) throw Object.assign(new Error('Organization not found.'), { status: 404 });
  const d = data as Record<string, any>;
  if (d.submitAction === 'submit' && (!d.confidentialityAgreed || !d.ipTermsAgreed)) {
    throw Object.assign(new Error('Confidentiality and deliverable IP terms must be accepted before submitting.'), { status: 400, code: 'terms_required' });
  }
  const calculatedBudgetCap =
    d.rateAmount !== null && d.rateAmount !== undefined
      ? d.compensationModel === 'hourly'
        ? Number((d.rateAmount * d.estimatedHoursTotal).toFixed(2))
        : Number((d.rateAmount * d.estimatedTaskCount).toFixed(2))
      : null;
  const status = d.submitAction === 'submit' ? 'submitted' : 'draft';
  const { data: row, error: ie } = await admin
    .from('company_projects')
    .insert({
      organization_id: orgId,
      organization_name: String(org.name),
      title: d.title,
      short_description: d.shortDescription,
      workflow_type: d.workflowType,
      domains: d.domains,
      required_skills: d.requiredSkills,
      required_languages: d.requiredLanguages,
      eligible_countries: d.eligibleCountries,
      experience_level: d.experienceLevel,
      identity_verification_required: d.identityVerificationRequired,
      linkedin_verification_required: d.linkedInVerificationRequired,
      assessment_required: d.assessmentRequired,
      data_types: d.dataTypes,
      dataset_id: d.datasetId || null,
      target_contributor_count: d.targetContributorCount,
      visibility: d.visibility,
      start_date: d.startDate || null,
      end_date: d.endDate || null,
      expected_weekly_hours: d.expectedWeeklyHours,
      milestones: (d.milestones || []).map((m: Record<string, unknown>) => ({ ...m, status: m.status || 'pending' })),
      compensation_model: d.compensationModel,
      rate_amount: d.rateAmount ?? null,
      currency: d.currency,
      estimated_task_count: d.estimatedTaskCount,
      estimated_hours_total: d.estimatedHoursTotal,
      calculated_budget_cap: calculatedBudgetCap,
      quality_mode: d.qualityMode,
      sampling_percentage: d.samplingPercentage,
      rubric_criteria: d.rubricCriteria,
      confidentiality_agreed: d.confidentialityAgreed,
      ip_terms_agreed: d.ipTermsAgreed,
      status,
      created_by: uid,
    })
    .select('*')
    .single<Row>();
  if (ie) throw ie;
  await admin.from('task_batches').insert({
    project_id: row.id,
    title: `${d.title} — Initial Calibration Batch`,
    total_items: d.estimatedTaskCount || 10,
    completed_items: 0,
    in_review_items: 0,
    status: 'draft',
  });
  await writeAudit({
    actorId: uid,
    actorEmail: '',
    actorRole: 'company',
    action: 'company_project_created',
    targetType: 'project',
    targetId: String(row.id),
    summary: `Created project "${d.title}" with status "${status}"`,
  });
  return mapProjectRow(row);
}

export async function updateCompanyProject(
  orgId: string,
  projectId: string,
  patch: Record<string, unknown>,
  isAdmin = false,
): Promise<CompanyProject> {
  const existing = await getProjectById(projectId);
  if (!existing) throw Object.assign(new Error('Project not found.'), { status: 404 });
  if (!isAdmin && existing.organizationId !== orgId) {
    throw Object.assign(new Error('Cannot modify a project owned by another organization.'), { status: 403, code: 'forbidden_tenant' });
  }
  const update: Row = { updated_at: new Date().toISOString() };
  if (typeof patch.title === 'string' && patch.title.trim().length >= 3) update.title = patch.title.trim();
  if (typeof patch.shortDescription === 'string' && patch.shortDescription.trim().length >= 10) update.short_description = patch.shortDescription.trim();
  if (typeof patch.qualityMode === 'string') update.quality_mode = patch.qualityMode;
  if (typeof patch.samplingPercentage === 'number') update.sampling_percentage = patch.samplingPercentage;
  if (typeof patch.visibility === 'string') update.visibility = patch.visibility;
  if (typeof patch.status === 'string' && patch.status !== existing.status) {
    if (!isAdmin) {
      const transitions: Record<string, string[]> = {
        draft: ['submitted'],
        submitted: ['draft'],
        active: ['paused'],
        paused: ['active'],
      };
      if (!(transitions[existing.status] || []).includes(patch.status)) {
        throw Object.assign(
          new Error(`Project status cannot change from ${existing.status} to ${patch.status}.`),
          { status: 409, code: 'invalid_transition' },
        );
      }
      if (patch.status === 'submitted' && (!existing.confidentialityAgreed || !existing.ipTermsAgreed)) {
        throw Object.assign(
          new Error('Confidentiality and deliverable IP terms must be accepted before submitting.'),
          { status: 400, code: 'terms_required' },
        );
      }
    }
    update.status = patch.status;
  }
  const changedStatus = typeof patch.status === 'string' && patch.status !== existing.status;
  const { data, error } = await adminClient()
    .from('company_projects')
    .update(update)
    .eq('id', projectId)
    .select('*')
    .single<Row>();
  if (error) throw error;
  if (changedStatus) {
    await createOrganizationNotification(existing.organizationId, {
      category: 'project',
      title: `Project status changed to ${String(patch.status).replace(/_/g, ' ')}`,
      body: `"${existing.title}" moved from ${existing.status.replace(/_/g, ' ')} to ${String(patch.status).replace(/_/g, ' ')}.`,
      href: `/company/projects/${projectId}`,
      eventKey: `project:${projectId}:${String(patch.status)}:${String(data.updated_at)}`,
    });
  }
  return mapProjectRow(data);
}

export async function listOrganizationMembers(orgId: string) {
  const { data, error } = await adminClient()
    .from('organization_members')
    .select('*, app_users(display_name,email)')
    .eq('organization_id', orgId)
    .order('joined_at');
  if (error) throw error;
  return ((data || []) as Row[]).map((m) => mapMembership({
    ...m,
    app_users: Array.isArray(m.app_users) ? m.app_users[0] : m.app_users,
  }));
}

// ---------------------------------------------------------------------------
// Company talent, invitations, workspace, QA, datasets, billing, notifications
// ---------------------------------------------------------------------------

export async function listTalentCandidates(
  orgId: string,
  projectId: string,
  q: string,
  filters: {
    skill?: string;
    domain?: string;
    availability?: string;
    country?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  const admin = adminClient();
  let project: CompanyProject | null = null;
  if (projectId) {
    project = await getProjectById(projectId);
    if (project && project.organizationId !== orgId) {
      throw Object.assign(new Error('Project belongs to another organization.'), { status: 403, code: 'forbidden_tenant' });
    }
  }
  const { data: rows, error } = await admin
    .from('contributor_profiles')
    .select('*')
    .in('visibility', ['public', 'unlisted'])
    .order('updated_at', { ascending: false });
  if (error) throw error;
  const { data: shortlisted } = await admin
    .from('project_shortlists')
    .select('contributor_id')
    .eq('organization_id', orgId);
  const shortSet = new Set(((shortlisted || []) as Row[]).map((r) => String(r.contributor_id)));
  const { data: invites } = await admin
    .from('project_invitations')
    .select('contributor_id, project_id, company_projects!inner(organization_id)')
    .eq('company_projects.organization_id', orgId);
  const inviteMap = new Map<string, string[]>();
  for (const inv of (invites || []) as Row[]) {
    const id = String(inv.contributor_id);
    inviteMap.set(id, [...(inviteMap.get(id) || []), String(inv.project_id)]);
  }
  const allCandidates: ContributorMatchCandidate[] = [];
  for (const row of (rows || []) as Row[]) {
    const uid = String(row.user_id);
    const skills = await listSkills(uid);
    const skillNames = skills.map((s) => String(s.skill_name));
    const required = project?.requiredSkills || [];
    const matched = required.filter((r) => skillNames.some((s) => s.toLowerCase() === r.toLowerCase()));
    const missing = required.filter((r) => !matched.includes(r));
    const domains = arr(row.domain_tags);
    const candidate: ContributorMatchCandidate = {
      uid,
      displayName: String(row.full_name || 'OppSift Contributor'),
      portfolioSlug: String(row.slug || ''),
      headline: String(row.headline || ''),
      country: String(row.country || row.country_code || ''),
      languages: arr(row.language_matrix).map((l) => String((l as unknown as Row)?.language || '')).filter(Boolean),
      skills: skillNames,
      availabilityStatus: String(row.availability_status || 'available_now') as ContributorMatchCandidate['availabilityStatus'],
      domains,
      verifiedCredentialCount: Array.isArray(row.verified_badges) ? (row.verified_badges as unknown[]).length : 0,
      assessmentsPassedCount: 0,
      matchReasons: matched.map((m) => `Matches required skill: ${m}`),
      missingCriteria: missing,
      shortlisted: shortSet.has(uid),
      invitedToProjectIds: inviteMap.get(uid) || [],
    };
    allCandidates.push(candidate);
  }
  const ql = q.toLowerCase();
  const skill = (filters.skill || '').toLowerCase();
  const domain = (filters.domain || '').toLowerCase();
  const availability = filters.availability || '';
  const country = (filters.country || '').toLowerCase();
  const filtered = allCandidates
    .filter((c) => {
      if (ql) {
        const hay = [c.displayName, c.headline, c.country, ...c.skills, ...c.languages]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      if (skill && !c.skills.some((s) => s.toLowerCase().includes(skill))) return false;
      if (domain && !(c.domains || []).some((d) => d.toLowerCase().includes(domain))) return false;
      if (availability && c.availabilityStatus !== availability) return false;
      if (country && !c.country.toLowerCase().includes(country)) return false;
      return true;
    })
    .sort((a, b) => b.matchReasons.length - a.matchReasons.length);
  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.min(50, Math.max(1, filters.pageSize || 6));
  const total = filtered.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  return {
    candidates: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    filterOptions: {
      skills: Array.from(new Set(allCandidates.flatMap((c) => c.skills))).sort(),
      domains: Array.from(new Set(allCandidates.flatMap((c) => c.domains || []))).sort(),
      availabilities: Array.from(new Set(allCandidates.map((c) => c.availabilityStatus).filter(Boolean) as string[])).sort(),
      countries: Array.from(new Set(allCandidates.map((c) => c.country).filter(Boolean))).sort(),
    },
  };
}

export async function toggleShortlist(orgId: string, uid: string, actorId: string): Promise<boolean> {
  const admin = adminClient();
  const { data: existing, error } = await admin
    .from('project_shortlists')
    .select('id')
    .eq('organization_id', orgId)
    .eq('contributor_id', uid)
    .is('project_id', null)
    .maybeSingle<Row>();
  if (error) throw error;
  if (existing) {
    const { error: de } = await admin.from('project_shortlists').delete().eq('id', existing.id);
    if (de) throw de;
    return false;
  }
  const { error: ie } = await admin.from('project_shortlists').insert({
    organization_id: orgId,
    project_id: null,
    contributor_id: uid,
    created_by: actorId,
  });
  if (ie) throw ie;
  return true;
}

export async function createCompanyInvitation(
  orgId: string,
  projectId: string,
  contributorUid: string,
  message: string,
): Promise<CompanyInvitationRecord> {
  const admin = adminClient();
  const project = await getProjectById(projectId);
  if (!project || project.organizationId !== orgId) {
    throw Object.assign(new Error('Project not found in your organization.'), { status: 404 });
  }
  const { data: profile } = await admin
    .from('contributor_profiles')
    .select('full_name, visibility, allow_company_enquiries')
    .eq('user_id', contributorUid)
    .maybeSingle<Row>();
  if (!profile || !['public', 'unlisted'].includes(String(profile.visibility))) {
    throw Object.assign(new Error('Contributor profile not found.'), { status: 404 });
  }
  if (!profile.allow_company_enquiries) {
    throw Object.assign(new Error('This contributor does not accept company invitations.'), { status: 403, code: 'enquiries_disabled' });
  }
  const { data: existing } = await admin
    .from('project_invitations')
    .select('id')
    .eq('project_id', projectId)
    .eq('contributor_id', contributorUid)
    .eq('status', 'sent')
    .maybeSingle<Row>();
  if (existing) {
    throw Object.assign(new Error('A pending invitation already exists for this contributor and project.'), { status: 409, code: 'duplicate_invitation' });
  }
  const { data, error } = await admin
    .from('project_invitations')
    .insert({ project_id: projectId, contributor_id: contributorUid, message, status: 'sent' })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await admin.from('project_assignments').upsert(
    { project_id: projectId, contributor_id: contributorUid, status: 'invited' },
    { onConflict: 'project_id,contributor_id', ignoreDuplicates: true },
  );
  await admin.from('notifications').insert({
    recipient_user_id: contributorUid,
    category: 'project',
    title: 'New project invitation',
    summary: `${project.organizationName} invited you to ${project.title}.`,
    detail: message,
    action_href: '/contributor/projects',
  });
  await createOrganizationNotification(orgId, {
    category: 'talent',
    title: 'Contributor invitation sent',
    body: `${String(profile.full_name || 'Contributor')} was invited to "${project.title}".`,
    href: '/company/invitations',
    eventKey: `invitation-created:${String(data.id)}`,
  });
  return {
    id: String(data.id),
    projectId,
    projectTitle: project.title,
    contributorUid,
    contributorName: String(profile.full_name || 'Contributor'),
    message,
    status: 'sent',
    sentAt: iso(data.sent_at),
  };
}

export async function listCompanyInvitations(orgId: string): Promise<CompanyInvitationRecord[]> {
  const admin = adminClient();
  const { data, error } = await admin
    .from('project_invitations')
    .select('*, company_projects!inner(title, organization_id)')
    .eq('company_projects.organization_id', orgId)
    .order('sent_at', { ascending: false });
  if (error) throw error;
  const rows = (data || []) as Row[];
  if (rows.length === 0) return [];
  const contributorIds = Array.from(new Set(rows.map((r) => String(r.contributor_id))));
  const { data: profiles } = await admin
    .from('contributor_profiles')
    .select('user_id, full_name')
    .in('user_id', contributorIds);
  const nameByUid = new Map(((profiles || []) as Row[]).map((p) => [String(p.user_id), String(p.full_name || 'Contributor')]));
  return rows.map((r) => {
    const p = r.company_projects as Row | Row[] | undefined;
    const project = Array.isArray(p) ? p[0] : p;
    return {
      id: String(r.id),
      projectId: String(r.project_id),
      projectTitle: String(project?.title || 'Project'),
      contributorUid: String(r.contributor_id),
      contributorName: nameByUid.get(String(r.contributor_id)) || 'Contributor',
      message: String(r.message || ''),
      status: String(r.status) as CompanyInvitationRecord['status'],
      sentAt: iso(r.sent_at),
    };
  });
}

export async function getCompanyWorkspace(orgId: string): Promise<{
  batches: CompanyTaskBatch[];
  qaReviews: CompanyQAReviewItem[];
  tasks: Array<{ id: string; projectId: string; batchId: string | null; title: string; status: string; requiredSkills: string[] }>;
  assignments: Array<{ id: string; taskId: string; contributorUid: string; status: string; updatedAt: string }>;
  submissions: Array<{ id: string; taskId: string; projectId: string; contributorUid: string; submissionReference: string; status: string; updatedAt: string }>;
}> {
  const admin = adminClient();
  const { data: projects } = await admin.from('company_projects').select('id, title, organization_id').eq('organization_id', orgId);
  const projectIds = ((projects || []) as Row[]).map((p) => String(p.id));
  if (projectIds.length === 0) return { batches: [], qaReviews: [], tasks: [], assignments: [], submissions: [] };
  const [{ data: batches }, { data: reviews }, { data: taskRows }, { data: submissionRows }] = await Promise.all([
    admin.from('task_batches').select('*').in('project_id', projectIds).order('created_at', { ascending: false }),
    admin.from('qa_reviews').select('*, task_submissions(submitted_at, contributor_id, response_payload, task_id)').in('project_id', projectIds).order('created_at', { ascending: false }),
    admin.from('tasks').select('id, project_id, batch_id, title, status, required_skills').in('project_id', projectIds).order('created_at', { ascending: false }),
    admin.from('task_submissions').select('id, task_id, project_id, contributor_id, submission_reference, status, updated_at').in('project_id', projectIds).order('updated_at', { ascending: false }),
  ]);
  const taskIds = ((taskRows || []) as Row[]).map((t) => String(t.id));
  const assignmentRows = taskIds.length > 0
    ? (await admin.from('task_assignments').select('id, task_id, contributor_id, status, updated_at').in('task_id', taskIds)).data
    : [];
  const projectMap = new Map(((projects || []) as Row[]).map((p) => [String(p.id), String(p.title)]));
  return {
    tasks: ((taskRows || []) as Row[]).map((t) => ({
      id: String(t.id),
      projectId: String(t.project_id),
      batchId: t.batch_id ? String(t.batch_id) : null,
      title: String(t.title),
      status: String(t.status || 'draft'),
      requiredSkills: arr(t.required_skills),
    })),
    assignments: ((assignmentRows || []) as Row[]).map((a) => ({
      id: String(a.id),
      taskId: String(a.task_id),
      contributorUid: String(a.contributor_id),
      status: String(a.status || 'available'),
      updatedAt: iso(a.updated_at),
    })),
    submissions: ((submissionRows || []) as Row[]).map((s) => ({
      id: String(s.id),
      taskId: String(s.task_id),
      projectId: String(s.project_id),
      contributorUid: String(s.contributor_id),
      submissionReference: String(s.submission_reference || ''),
      status: String(s.status || 'draft'),
      updatedAt: iso(s.updated_at),
    })),
    batches: ((batches || []) as Row[]).map((b) => ({
      id: String(b.id),
      projectId: String(b.project_id),
      title: String(b.title),
      totalItems: Number(b.total_items || 0),
      completedItems: Number(b.completed_items || 0),
      inReviewItems: Number(b.in_review_items || 0),
      status: String(b.status) as CompanyTaskBatch['status'],
      createdAt: iso(b.created_at),
    })),
    qaReviews: ((reviews || []) as Row[]).map((r) => {
      const s = r.task_submissions as Row | Row[] | undefined;
      const sub = Array.isArray(s) ? s[0] : s;
      return {
        id: String(r.id),
        submissionId: r.submission_id ? String(r.submission_id) : null,
        taskId: sub?.task_id ? String(sub.task_id) : null,
        projectId: String(r.project_id),
        projectTitle: String(r.project_title || projectMap.get(String(r.project_id)) || 'Project'),
        taskTitle: String(r.task_title || 'Task'),
        submissionReference: String(r.submission_reference || ''),
        contributorUid: String(r.contributor_id),
        contributorName: String(r.contributor_name || 'Contributor'),
        submittedAt: iso(sub?.submitted_at || r.created_at),
        qualityMode: String(r.quality_mode || 'single_review') as CompanyQAReviewItem['qualityMode'],
        status: String(r.status) as CompanyQAReviewItem['status'],
        rubricScores: obj(r.rubric_scores, {}),
        reviewerUid: r.reviewer_id ? String(r.reviewer_id) : null,
        reviewerNotes: String(r.reviewer_notes || ''),
        responseExcerpt: String(r.response_excerpt || ''),
        responsePayload: obj(sub?.response_payload, {}),
      };
    }),
  };
}

export async function decideQaReview(
  reviewId: string,
  orgId: string,
  reviewerUid: string,
  reviewerRole: string,
  input: { status: string; reviewerNotes: string; rubricScores: Record<string, number> },
): Promise<CompanyQAReviewItem> {
  const admin = adminClient();
  const { data: review, error } = await admin.from('qa_reviews').select('*').eq('id', reviewId).maybeSingle<Row>();
  if (error) throw error;
  if (!review) throw Object.assign(new Error('Review item not found.'), { status: 404 });
  const project = await getProjectById(String(review.project_id));
  if (!project || (project.organizationId !== orgId && reviewerRole !== 'admin')) {
    throw Object.assign(new Error('Unauthorized organization review.'), { status: 403, code: 'forbidden_tenant' });
  }
  if (String(review.contributor_id) === reviewerUid) {
    throw Object.assign(new Error('Contributors cannot approve or finalize their own submissions.'), { status: 403, code: 'self_approval_forbidden' });
  }
  if (!['pending_review', 'escalated'].includes(String(review.status))) {
    throw Object.assign(new Error('A QA decision has already been recorded for this submission. Reopen is not permitted.'), { status: 409, code: 'invalid_transition' });
  }
  const { data: updated, error: ue } = await admin
    .from('qa_reviews')
    .update({
      status: input.status,
      reviewer_notes: input.reviewerNotes,
      rubric_scores: input.rubricScores,
      reviewer_id: reviewerUid,
    })
    .eq('id', reviewId)
    .eq('status', String(review.status))
    .select('*')
    .single<Row>();
  if (ue) throw ue;
  if (review.submission_id) {
    const submissionStatus =
      input.status === 'approved'
        ? 'approved'
        : input.status === 'revision_requested'
          ? 'revision_required'
          : input.status === 'rejected'
            ? 'revision_required'
            : 'awaiting_review';
    const { data: sub } = await admin
      .from('task_submissions')
      .select('task_id, contributor_id, project_id, is_practice_exercise')
      .eq('id', review.submission_id)
      .maybeSingle<Row>();
    await admin
      .from('task_submissions')
      .update({ status: submissionStatus, reviewer_feedback: input.reviewerNotes })
      .eq('id', review.submission_id);
    if (sub) {
      await admin
        .from('task_assignments')
        .update({ status: submissionStatus === 'approved' ? 'approved' : submissionStatus === 'revision_required' ? 'revision_required' : 'awaiting_review' })
        .eq('task_id', sub.task_id)
        .eq('contributor_id', sub.contributor_id);
      await admin.from('notifications').insert({
        recipient_user_id: sub.contributor_id,
        category: 'task',
        title: `Submission ${input.status.replace(/_/g, ' ')}`,
        summary: input.reviewerNotes,
        detail: `Review decision recorded for submission ${review.submission_reference}.`,
        action_href: '/contributor/submissions',
      });
      if (input.status === 'approved') {
        // Approval records an approved task-based earning entry only when the task
        // carries an explicit non-zero rate. It does not mark funds as paid.
        const { data: taskRow } = await admin
          .from('tasks')
          .select('compensation_model, compensation_rate, currency, is_practice_exercise')
          .eq('id', sub.task_id)
          .maybeSingle<Row>();
        const rate = Number(taskRow?.compensation_rate || 0);
        const isTaskBased = String(taskRow?.compensation_model || '') === 'task_based';
        if (taskRow && isTaskBased && rate > 0 && !taskRow.is_practice_exercise) {
          const { data: existingEarning, error: earningLookupError } = await admin
            .from('earnings')
            .select('id')
            .eq('source_type', 'task_submission')
            .eq('source_reference_id', String(review.submission_id))
            .maybeSingle<Row>();
          if (earningLookupError) throw earningLookupError;
          if (!existingEarning) {
            const { error: earningInsertError } = await admin.from('earnings').insert({
              contributor_id: sub.contributor_id,
              project_id: sub.project_id,
              source_type: 'task_submission',
              source_reference_id: String(review.submission_id),
              compensation_type: 'task_based',
              amount: Number(rate.toFixed(2)),
              currency: String(taskRow.currency || 'USD'),
              status: 'approved',
            });
            if (earningInsertError) throw earningInsertError;
          }
        }
      }
    }
  }
  await createOrganizationNotification(project.organizationId, {
    category: 'quality',
    title: `Submission marked ${input.status.replace(/_/g, ' ')}`,
    body: `Submission ${String(review.submission_reference || '')} was marked ${input.status.replace(/_/g, ' ')}.`,
    href: '/company/quality',
    eventKey: `review-decision:${reviewId}:${input.status}`,
  });
  return {
    id: String(updated.id),
    projectId: String(updated.project_id),
    projectTitle: project.title,
    taskTitle: String(updated.task_title || ''),
    submissionReference: String(updated.submission_reference || ''),
    contributorUid: String(updated.contributor_id),
    contributorName: String(updated.contributor_name || ''),
    submittedAt: iso(updated.created_at),
    qualityMode: String(updated.quality_mode || 'single_review') as CompanyQAReviewItem['qualityMode'],
    status: String(updated.status) as CompanyQAReviewItem['status'],
    rubricScores: obj(updated.rubric_scores, {}),
    reviewerUid: String(updated.reviewer_id || reviewerUid),
    reviewerNotes: String(updated.reviewer_notes || ''),
    responseExcerpt: String(updated.response_excerpt || ''),
  };
}

function mapDataset(d: Row): CompanyDataset {
  return {
    id: String(d.id),
    organizationId: String(d.organization_id),
    name: String(d.name),
    projectId: d.project_id ? String(d.project_id) : null,
    projectTitle: String(d.project_title || ''),
    dataTypes: arr(d.data_types),
    schemaSummary: String(d.schema_summary || ''),
    itemCount: Number(d.item_count || 0),
    version: String(d.version || 'v1.0'),
    retentionDays: Number(d.retention_days || 90),
    piiRedactionPolicy: String(d.pii_redaction_policy || ''),
    status: String(d.status) as CompanyDataset['status'],
    createdAt: iso(d.created_at),
    updatedAt: iso(d.updated_at || d.created_at),
  };
}

export async function listDatasets(orgId: string): Promise<CompanyDataset[]> {
  const { data, error } = await adminClient()
    .from('company_datasets')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapDataset);
}

export async function queryDatasets(
  orgId: string,
  filters: {
    q?: string;
    projectId?: string;
    status?: string;
    sort?: string;
    page?: number;
    pageSize?: number;
  },
) {
  const admin = adminClient();
  const [all, projects] = await Promise.all([
    listDatasets(orgId),
    admin.from('company_projects').select('id, title').eq('organization_id', orgId),
  ]);
  const q = (filters.q || '').trim().toLowerCase();
  const filtered = all.filter((d) => {
    if (q) {
      const hay = [d.name, d.schemaSummary, d.piiRedactionPolicy, d.projectTitle, ...d.dataTypes]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.projectId && d.projectId !== filters.projectId) return false;
    if (filters.status && d.status !== filters.status) return false;
    return true;
  });
  const sort = filters.sort || 'created_desc';
  filtered.sort((a, b) => {
    if (sort === 'created_asc') return a.createdAt.localeCompare(b.createdAt);
    if (sort === 'name_asc') return a.name.localeCompare(b.name);
    if (sort === 'name_desc') return b.name.localeCompare(a.name);
    if (sort === 'items_desc') return b.itemCount - a.itemCount;
    return b.createdAt.localeCompare(a.createdAt);
  });
  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.min(50, Math.max(1, filters.pageSize || 10));
  const total = filtered.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  return {
    datasets: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    filterOptions: {
      projects: ((projects.data || []) as Row[]).map((p) => ({ id: String(p.id), title: String(p.title) })),
      statuses: ['registered_metadata', 'schema_validated', 'archived'],
    },
    storage: {
      configured: isStorageConfigured(),
      fileUploadsAvailable: isStorageConfigured(),
      structuredContentAvailable: false,
      notice: isStorageConfigured()
        ? 'Dataset files are stored in private Supabase Storage. Downloads use short-lived signed URLs.'
        : 'Dataset records store metadata only. Cloud file storage is not configured, so files cannot be uploaded or downloaded.',
    },
  };
}

export async function getDataset(orgId: string, datasetId: string): Promise<CompanyDataset | null> {
  const { data, error } = await adminClient()
    .from('company_datasets')
    .select('*')
    .eq('organization_id', orgId)
    .eq('id', datasetId)
    .maybeSingle<Row>();
  if (error) throw error;
  return data ? mapDataset(data) : null;
}

export async function updateDataset(
  orgId: string,
  datasetId: string,
  patch: Record<string, any>,
): Promise<CompanyDataset> {
  const existing = await getDataset(orgId, datasetId);
  if (!existing) throw Object.assign(new Error('Dataset not found in your organization.'), { status: 404, code: 'not_found' });
  if (existing.status === 'archived') {
    throw Object.assign(new Error('Archived datasets are read-only.'), { status: 409, code: 'invalid_transition' });
  }
  if (patch.status === 'schema_validated' && existing.status !== 'registered_metadata') {
    throw Object.assign(new Error(`Dataset cannot move from ${existing.status} to schema_validated.`), { status: 409, code: 'invalid_transition' });
  }
  let project: CompanyProject | null = null;
  if (patch.projectId) {
    project = await getProjectById(String(patch.projectId));
    if (!project) throw Object.assign(new Error('Project not found in your organization.'), { status: 404, code: 'not_found' });
    if (project.organizationId !== orgId) {
      throw Object.assign(new Error('Invalid project association.'), { status: 403, code: 'forbidden_tenant' });
    }
  } else if (patch.projectId === null) {
    project = null;
  } else if (existing.projectId) {
    project = await getProjectById(existing.projectId);
  }
  const update: Row = { updated_at: new Date().toISOString() };
  const map: Record<string, string> = {
    name: 'name',
    dataTypes: 'data_types',
    schemaSummary: 'schema_summary',
    itemCount: 'item_count',
    retentionDays: 'retention_days',
    piiRedactionPolicy: 'pii_redaction_policy',
    status: 'status',
  };
  for (const [key, col] of Object.entries(map)) {
    if (patch[key] !== undefined) update[col] = patch[key];
  }
  if (patch.projectId !== undefined) {
    update.project_id = patch.projectId;
    update.project_title = project?.title || 'Unassigned Dataset Inventory';
  }
  const { data, error } = await adminClient()
    .from('company_datasets')
    .update(update)
    .eq('organization_id', orgId)
    .eq('id', datasetId)
    .select('*')
    .single<Row>();
  if (error) throw error;
  return mapDataset(data);
}

export async function createDataset(
  orgId: string,
  input: Record<string, any>,
): Promise<CompanyDataset> {
  const admin = adminClient();
  let project: CompanyProject | null = null;
  if (input.projectId) {
    project = await getProjectById(String(input.projectId));
    if (!project || project.organizationId !== orgId) {
      throw Object.assign(new Error('Invalid project association.'), { status: 403, code: 'forbidden_tenant' });
    }
  }
  const { data, error } = await admin
    .from('company_datasets')
    .insert({
      organization_id: orgId,
      name: input.name,
      project_id: input.projectId || null,
      project_title: project?.title || 'Unassigned Dataset Inventory',
      data_types: input.dataTypes,
      schema_summary: input.schemaSummary,
      item_count: input.itemCount,
      version: 'v1.0',
      retention_days: input.retentionDays,
      pii_redaction_policy: input.piiRedactionPolicy,
      status: 'registered_metadata',
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  return mapDataset(data);
}

export async function getCompanyBilling(orgId: string) {
  const admin = adminClient();
  const org = await getOrganizationBundle(orgId);
  const projects = await listOrganizationProjects(orgId);
  const { data: invoices } = await admin.from('invoices').select('*').eq('organization_id', orgId).order('created_at', { ascending: false });
  const mapped: CompanyInvoice[] = ((invoices || []) as Row[]).map((i) => ({
    id: String(i.id),
    invoiceNumber: String(i.invoice_number),
    organizationId: String(i.organization_id),
    periodLabel: String(i.period_label || ''),
    amount: Number(i.amount || 0),
    currency: String(i.currency || 'USD'),
    status: String(i.status) as CompanyInvoice['status'],
    issuedAt: isoOrNull(i.issued_at) || '',
    dueDate: i.due_date ? String(i.due_date) : '',
  }));
  return {
    currency: org?.organization.billingCurrency || 'USD',
    billingContactEmail: org?.organization.billingContactEmail || '',
    paymentProviderConfigured: false,
    totalEstimatedBudgetCap: projects.reduce((acc, p) => acc + (p.calculatedBudgetCap || 0), 0),
    invoices: mapped,
    transactions: [],
  };
}

function mapCompanyNotification(n: Row): CompanyNotificationItem {
  const rawCategory = String(n.category || 'project');
  const category: CompanyNotificationItem['category'] =
    rawCategory === 'system'
      ? 'system'
      : rawCategory === 'billing'
        ? 'billing'
        : rawCategory === 'quality' || rawCategory === 'task'
          ? 'quality'
          : rawCategory === 'talent'
            ? 'talent'
            : 'project';
  return {
    id: String(n.id),
    category,
    title: String(n.title),
    body: String(n.summary || n.detail || ''),
    href: String(n.action_href || '/company/dashboard'),
    read: Boolean(n.read),
    createdAt: iso(n.created_at),
    ...(n.event_key ? { eventKey: String(n.event_key) } : {}),
  };
}

export async function listOrganizationNotifications(orgId: string): Promise<CompanyNotificationItem[]> {
  const { data, error } = await adminClient()
    .from('notifications')
    .select('*')
    .eq('recipient_organization_id', orgId)
    .is('superseded_at', null)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapCompanyNotification);
}

const DEFAULT_NOTIFICATION_CATEGORIES: Record<CompanyNotificationCategory, boolean> = {
  project: true,
  quality: true,
  talent: true,
  billing: true,
  system: true,
};

export async function getCompanyUserPreferences(
  uid: string,
  orgId: string,
): Promise<CompanyUserPreferences> {
  const admin = adminClient();
  const { data, error } = await admin
    .from('company_user_preferences')
    .select('*')
    .eq('user_id', uid)
    .maybeSingle<Row>();
  if (error) throw error;
  let defaultTz = 'UTC';
  if (!data?.timezone) {
    const { data: org } = await admin.from('organizations').select('timezone').eq('id', orgId).maybeSingle<Row>();
    if (org?.timezone) defaultTz = String(org.timezone);
  }
  const storedCategories = obj<Record<string, boolean>>(data?.notification_categories, {});
  const notificationCategories: Record<CompanyNotificationCategory, boolean> = {
    project: storedCategories.project !== false,
    quality: storedCategories.quality !== false,
    talent: storedCategories.talent !== false,
    billing: storedCategories.billing !== false,
    system: storedCategories.system !== false,
  };
  return {
    inAppNotifications: data ? Boolean(data.in_app_notifications) : true,
    emailNotifications: data ? Boolean(data.email_notifications) : true,
    notificationCategories,
    timezone: String(data?.timezone || defaultTz),
    dateFormat: String(data?.date_format || 'locale') === 'iso' ? 'iso' : 'locale',
    updatedAt: iso(data?.updated_at || new Date().toISOString()),
  };
}

export async function updateCompanyUserPreferences(
  uid: string,
  orgId: string,
  patch: Partial<CompanyUserPreferences>,
): Promise<CompanyUserPreferences> {
  const current = await getCompanyUserPreferences(uid, orgId);
  const merged: CompanyUserPreferences = {
    ...current,
    ...patch,
    notificationCategories: {
      ...current.notificationCategories,
      ...(patch.notificationCategories || {}),
    },
    updatedAt: new Date().toISOString(),
  };
  const { error } = await adminClient()
    .from('company_user_preferences')
    .upsert(
      {
        user_id: uid,
        organization_id: orgId,
        in_app_notifications: merged.inAppNotifications,
        email_notifications: merged.emailNotifications,
        notification_categories: merged.notificationCategories,
        timezone: merged.timezone,
        date_format: merged.dateFormat,
        updated_at: merged.updatedAt,
      },
      { onConflict: 'user_id' },
    );
  if (error) throw error;
  return merged;
}

export async function queryOrganizationNotifications(
  orgId: string,
  uid: string,
  opts: { filter?: string; category?: string; page?: number; pageSize?: number },
) {
  const prefs = await getCompanyUserPreferences(uid, orgId);
  const all = await listOrganizationNotifications(orgId);
  const prefsVisible = prefs.inAppNotifications
    ? all.filter((n) => prefs.notificationCategories[n.category] !== false)
    : [];
  const filtered = prefsVisible.filter((n) => {
    if (opts.category && n.category !== opts.category) return false;
    if ((opts.filter === 'unread' || opts.filter === 'true') && n.read) return false;
    return true;
  });
  const page = Math.max(1, opts.page || 1);
  const pageSize = Math.min(50, Math.max(1, opts.pageSize || 10));
  const total = filtered.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  return {
    notifications: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    unreadCount: prefsVisible.filter((n) => !n.read).length,
    suppressedByPreference: !prefs.inAppNotifications,
    delivery: {
      inApp: true,
      emailConfigured: false,
      notice:
        'In-app notifications are stored in OppSift. External email delivery is not configured, so no email is sent.',
    },
    preferences: {
      inAppNotifications: prefs.inAppNotifications,
      notificationCategories: prefs.notificationCategories,
    },
  };
}

export async function markOrganizationNotificationRead(
  orgId: string,
  uid: string,
  notificationId?: string,
): Promise<{ updated: number; unreadCount: number; notification?: CompanyNotificationItem }> {
  const admin = adminClient();
  const all = await listOrganizationNotifications(orgId);
  let target: CompanyNotificationItem | undefined;
  if (notificationId) {
    target = all.find((n) => n.id === notificationId);
    if (!target) {
      throw Object.assign(new Error('Notification not found in your organization.'), { status: 404, code: 'not_found' });
    }
    await admin
      .from('notifications')
      .update({ read: true, updated_at: new Date().toISOString() })
      .eq('recipient_organization_id', orgId)
      .eq('id', notificationId);
  } else {
    await admin
      .from('notifications')
      .update({ read: true, updated_at: new Date().toISOString() })
      .eq('recipient_organization_id', orgId)
      .eq('read', false);
  }
  const after = await queryOrganizationNotifications(orgId, uid, {});
  return { updated: notificationId ? 1 : all.filter((n) => !n.read).length, unreadCount: after.unreadCount, notification: target };
}

function inAnalyticsRange(value: string | null | undefined, from: Date | null, to: Date | null): boolean {
  if (!from && !to) return true;
  if (!value) return false;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return false;
  if (from && time < from.getTime()) return false;
  if (to && time > to.getTime()) return false;
  return true;
}

export async function getCompanyAnalytics(
  orgId: string,
  filters: { period?: string; from?: string; to?: string; projectId?: string; status?: string; domain?: string },
): Promise<CompanyAnalyticsSummary> {
  let from: Date | null = null;
  let to: Date | null = null;
  let label = 'Current period (last 30 days)';
  if (filters.from || filters.to) {
    const fromDate = filters.from ? new Date(filters.from) : null;
    let toDate = filters.to ? new Date(filters.to) : null;
    if (fromDate && Number.isNaN(fromDate.getTime())) {
      throw Object.assign(new Error('Invalid from date.'), { status: 400, code: 'validation_error' });
    }
    if (toDate && Number.isNaN(toDate.getTime())) {
      throw Object.assign(new Error('Invalid to date.'), { status: 400, code: 'validation_error' });
    }
    if (toDate && filters.to && filters.to.length === 10) toDate.setUTCHours(23, 59, 59, 999);
    if (fromDate && toDate && fromDate > toDate) {
      throw Object.assign(new Error('The from date must not be after the to date.'), { status: 400, code: 'validation_error' });
    }
    from = fromDate;
    to = toDate;
    label = 'Custom range';
  } else if (filters.period === 'previous') {
    to = new Date();
    to.setUTCDate(to.getUTCDate() - 30);
    from = new Date(to);
    from.setUTCDate(from.getUTCDate() - 30);
    label = 'Previous 30 days';
  } else if (filters.period === 'all') {
    label = 'All recorded time';
  } else {
    to = new Date();
    from = new Date();
    from.setUTCDate(from.getUTCDate() - 30);
  }

  const admin = adminClient();
  const orgProjects = await listOrganizationProjects(orgId);
  const projectId = (filters.projectId || '').trim();
  const status = (filters.status || '').trim();
  const domain = (filters.domain || '').trim().toLowerCase();
  if (projectId && !orgProjects.some((p) => p.id === projectId)) {
    throw Object.assign(new Error('Project not found in your organization.'), { status: 404, code: 'not_found' });
  }
  const scopedProjects = orgProjects.filter((p) => {
    if (projectId && p.id !== projectId) return false;
    if (status && p.status !== status) return false;
    if (domain && !p.domains.some((d) => d.toLowerCase().includes(domain))) return false;
    return true;
  });
  const scopedProjectIds = scopedProjects.map((p) => p.id);
  const filtersShape = Boolean(projectId || status || domain);
  const projectsInRange = scopedProjects.filter((p) => inAnalyticsRange(p.createdAt, from, to));

  let taskList: Row[] = [];
  let submissionList: Row[] = [];
  let reviewList: Row[] = [];
  let datasetList: CompanyDataset[] = [];
  if (scopedProjectIds.length > 0) {
    const [taskRows, submissionRows, reviewRows, datasetRows] = await Promise.all([
      admin.from('tasks').select('id, project_id, status, created_at').in('project_id', scopedProjectIds),
      admin
        .from('task_submissions')
        .select('id, task_id, project_id, contributor_id, submission_reference, status, submitted_at, updated_at')
        .in('project_id', scopedProjectIds),
      admin
        .from('qa_reviews')
        .select('id, submission_id, project_id, status, submitted_at, created_at')
        .in('project_id', scopedProjectIds),
      listDatasets(orgId),
    ]);
    taskList = ((taskRows.data || []) as Row[]);
    submissionList = ((submissionRows.data || []) as Row[]);
    reviewList = ((reviewRows.data || []) as Row[]);
    datasetList = datasetRows;
  } else {
    datasetList = await listDatasets(orgId);
  }
  const allTasks = taskList.filter((t) => inAnalyticsRange(String(t.created_at || ''), from, to));
  const taskIds = allTasks.map((t) => String(t.id));
  const assignmentRows = taskIds.length > 0
    ? ((await admin.from('task_assignments').select('task_id, status, updated_at').in('task_id', taskIds)).data || []) as Row[]
    : [];
  const assignments = assignmentRows.filter((a) => inAnalyticsRange(String(a.updated_at || ''), from, to));
  const submissions = submissionList.filter((s) =>
    inAnalyticsRange(String(s.submitted_at || s.updated_at || ''), from, to),
  );
  const reviews = reviewList.filter((r) =>
    inAnalyticsRange(String(r.submitted_at || r.created_at || ''), from, to),
  );
  const allDatasets = datasetList.filter((d) => {
    if (filtersShape && (!d.projectId || !scopedProjectIds.includes(d.projectId))) return false;
    return inAnalyticsRange(d.createdAt, from, to);
  });

  const reviewsBySubmission = new Map<string, Row[]>();
  for (const review of reviews) {
    const sid = String(review.submission_id || '');
    if (!sid) continue;
    reviewsBySubmission.set(sid, [...(reviewsBySubmission.get(sid) || []), review]);
  }
  let approvedDeliverables = 0;
  let submittedDeliverables = 0;
  const completedTaskIds = new Set<string>();
  for (const submission of submissions) {
    if (submission.status !== 'draft' || submission.submitted_at) submittedDeliverables += 1;
    const linked = (reviewsBySubmission.get(String(submission.id)) || []).sort((a, b) =>
      String(b.created_at).localeCompare(String(a.created_at)),
    )[0];
    const effective = linked
      ? String(linked.status)
      : String(submission.status || 'draft');
    if (effective === 'approved') {
      approvedDeliverables += 1;
      completedTaskIds.add(String(submission.task_id));
    }
  }
  const inProgressTaskIds = new Set(
    assignments
      .filter((a) => ['accepted', 'in_progress'].includes(String(a.status)))
      .map((a) => String(a.task_id)),
  );
  const statusOrder = ['draft', 'submitted', 'under_review', 'active', 'paused', 'completed', 'archived'];
  const reviewStatuses: Array<[string, string]> = [
    ['approved', 'Approved'],
    ['pending_review', 'Pending review'],
    ['revision_requested', 'Revision requested'],
    ['rejected', 'Rejected'],
    ['escalated', 'Escalated'],
  ];
  const metrics = {
    projectsTotal: projectsInRange.length,
    projectsActive: projectsInRange.filter((p) => p.status === 'active').length,
    projectsCompleted: projectsInRange.filter((p) => p.status === 'completed').length,
    projectsByStatus: statusOrder
      .map((s) => ({ status: s, count: projectsInRange.filter((p) => p.status === s).length }))
      .filter((row) => row.count > 0),
    tasksCreated: allTasks.length,
    tasksInProgress: inProgressTaskIds.size,
    tasksCompleted: completedTaskIds.size,
    contributorAssignments: assignments.length,
    submissionsTotal: submissions.length,
    submittedDeliverables,
    approvedDeliverables,
    pendingReviews: reviews.filter((r) => r.status === 'pending_review').length,
    revisionRequests: reviews.filter((r) => r.status === 'revision_requested').length,
    rejectedReviews: reviews.filter((r) => r.status === 'rejected').length,
    datasetsTotal: allDatasets.length,
    datasetsArchived: allDatasets.filter((d) => d.status === 'archived').length,
    billableActivity: null as null,
  };
  const hasData =
    metrics.projectsTotal +
      metrics.tasksCreated +
      metrics.contributorAssignments +
      metrics.submissionsTotal +
      metrics.datasetsTotal +
      reviews.length >
    0;
  return {
    period: { from: from ? from.toISOString() : null, to: to ? to.toISOString() : null, label },
    filters: { projectId, status, domain },
    hasData,
    metrics,
    reviewDistribution: reviewStatuses.map(([value, reviewLabel]) => ({
      status: value,
      label: reviewLabel,
      count: reviews.filter((r) => r.status === value).length,
    })),
    filterOptions: {
      projects: orgProjects.map((p) => ({ id: p.id, title: p.title, status: p.status })),
      statuses: statusOrder.filter((s) => orgProjects.some((p) => p.status === s)),
      domains: Array.from(new Set(orgProjects.flatMap((p) => p.domains))).sort(),
    },
    financialNotice:
      'Billable activity and revenue are not shown because no payment provider or usage ledger is configured. Approval is not payment.',
  };
}

// ---------------------------------------------------------------------------
// Opportunities/admin mapping
// ---------------------------------------------------------------------------

export function mapOpportunityRow(row: Row): Opportunity {
  return {
    id: String(row.id),
    title: String(row.title),
    slug: String(row.slug),
    category: String(row.category || ''),
    expertiseAreas: arr(row.expertise_areas),
    description: String(row.description || ''),
    responsibilities: arr(row.responsibilities),
    requiredSkills: arr(row.required_skills),
    qualifications: arr(row.qualifications),
    experienceLevel: String(row.experience_level || 'intermediate') as Opportunity['experienceLevel'],
    eligibleCountries: arr(row.eligible_countries),
    isRemote: Boolean(row.is_remote),
    compensationMin: row.compensation_min === null || row.compensation_min === undefined ? null : Number(row.compensation_min),
    compensationMax: row.compensation_max === null || row.compensation_max === undefined ? null : Number(row.compensation_max),
    currency: String(row.currency || 'USD'),
    compensationModel: String(row.compensation_model || 'task_based') as Opportunity['compensationModel'],
    projectDuration: row.project_duration ? String(row.project_duration) : null,
    timeCommitment: row.time_commitment ? String(row.time_commitment) : null,
    applicationRequirements: arr(row.application_requirements),
    assessmentRequirements: arr(row.assessment_requirements),
    publicationStatus: String(row.publication_status || 'draft') as Opportunity['publicationStatus'],
    publishedAt: isoOrNull(row.published_at) || '',
    updatedAt: iso(row.updated_at),
  };
}

export function opportunityToRow(o: Opportunity, createdBy?: string): Row {
  return {
    slug: o.slug,
    title: o.title,
    category: o.category,
    expertise_areas: o.expertiseAreas,
    description: o.description,
    responsibilities: o.responsibilities,
    required_skills: o.requiredSkills,
    qualifications: o.qualifications,
    experience_level: o.experienceLevel,
    eligible_countries: o.eligibleCountries,
    is_remote: o.isRemote,
    compensation_min: o.compensationMin,
    compensation_max: o.compensationMax,
    currency: o.currency,
    compensation_model: o.compensationModel,
    project_duration: o.projectDuration,
    time_commitment: o.timeCommitment,
    application_requirements: o.applicationRequirements,
    assessment_requirements: o.assessmentRequirements,
    publication_status: o.publicationStatus,
    published_at: o.publishedAt || null,
    created_by: createdBy || null,
  };
}

export async function listOpportunities(publishedOnly = false): Promise<Opportunity[]> {
  let query = adminClient().from('opportunities').select('*').order('created_at', { ascending: false });
  if (publishedOnly) query = query.eq('publication_status', 'published');
  const { data, error } = await query;
  if (error) throw error;
  return ((data || []) as Row[]).map(mapOpportunityRow);
}

// Admin reads

export async function listAllPortfolios(): Promise<ContributorPortfolio[]> {
  const admin = adminClient();
  // Batch reads so the admin list does not issue per-profile queries and exhaust
  // Worker subrequest limits as the contributor base grows.
  const [profilesRes, skillsRes] = await Promise.all([
    admin.from('contributor_profiles').select('*').order('updated_at', { ascending: false }),
    admin.from('contributor_skills').select('*').order('created_at', { ascending: true }),
  ]);
  if (profilesRes.error) throw profilesRes.error;
  if (skillsRes.error) throw skillsRes.error;
  const skillsByUser = new Map<string, Row[]>();
  for (const skill of (skillsRes.data || []) as Row[]) {
    const id = String(skill.user_id);
    const list = skillsByUser.get(id) || [];
    list.push(skill);
    skillsByUser.set(id, list);
  }
  return ((profilesRes.data || []) as Row[]).map((row) => {
    const uid = String(row.user_id);
    return mapPortfolioRow(uid, row, {
      displayName: String(row.full_name || 'OppSift Contributor'),
      email: '',
    }, skillsByUser.get(uid) || []);
  });
}

export async function listAllOrganizations(): Promise<CompanyOrganization[]> {
  const { data, error } = await adminClient().from('organizations').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapOrganization);
}

export async function listAllProjects(): Promise<CompanyProject[]> {
  const { data, error } = await adminClient().from('company_projects').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map(mapProjectRow);
}

export async function listVerificationQueue(): Promise<AdminVerificationQueueItem[]> {
  const admin = adminClient();
  const [{ data: linkedin }, { data: identity }, { data: orgs }] = await Promise.all([
    admin.from('contributor_linkedin_verifications').select('*, app_users(display_name)').order('submitted_at', { ascending: false }),
    admin.from('contributor_identity_verifications').select('*, app_users(display_name)').neq('status', 'not_started'),
    admin.from('organizations').select('*').in('verification_status', ['pending_review', 'action_required', 'verified']),
  ]);
  const out: AdminVerificationQueueItem[] = [];
  for (const r of (linkedin || []) as Row[]) {
    const u = r.app_users as Row | undefined;
    out.push({
      id: String(r.id),
      subjectType: 'contributor_linkedin',
      subjectId: String(r.user_id),
      subjectName: String(u?.display_name || 'Contributor'),
      detailLabel: String(r.profile_url || ''),
      status: r.status === 'pending_review' ? 'pending_review' : r.status === 'verified' ? 'verified' : r.status === 'rejected' ? 'rejected' : 'action_required',
      submittedAt: iso(r.submitted_at || r.created_at),
      reviewerNotes: String(r.reviewer_feedback || ''),
    });
  }
  for (const r of (identity || []) as Row[]) {
    const u = r.app_users as Row | undefined;
    out.push({
      id: String(r.user_id),
      subjectType: 'contributor_identity',
      subjectId: String(r.user_id),
      subjectName: String(u?.display_name || 'Contributor'),
      detailLabel: `${r.selected_document_type || 'Document'} · ${r.country_code || ''}`,
      status: r.status === 'verified' ? 'verified' : r.status === 'failed' ? 'rejected' : 'pending_review',
      submittedAt: iso(r.updated_at || r.created_at),
      reviewerNotes: String(r.reviewer_message || ''),
    });
  }
  for (const r of (orgs || []) as Row[]) {
    out.push({
      id: String(r.id),
      subjectType: 'company_organization',
      subjectId: String(r.id),
      subjectName: String(r.name),
      detailLabel: `${r.industry || ''} · ${r.country || ''}`,
      status: r.verification_status === 'verified' ? 'verified' : r.verification_status === 'action_required' ? 'action_required' : 'pending_review',
      submittedAt: iso(r.updated_at || r.created_at),
      reviewerNotes: '',
    });
  }
  return out;
}

export async function decideVerification(
  id: string,
  input: { status: 'verified' | 'rejected' | 'action_required'; reviewerNotes: string },
  audit?: { actorId: string; actorEmail: string; actorRole: string; requestId?: string },
): Promise<AdminVerificationQueueItem> {
  const admin = adminClient();
  const queue = await listVerificationQueue();
  const item = queue.find((v) => v.id === id);
  if (!item) throw Object.assign(new Error('Verification record missing.'), { status: 404 });
  const now = new Date().toISOString();
  if (item.subjectType === 'contributor_linkedin') {
    const status = input.status === 'verified' ? 'verified' : input.status === 'rejected' ? 'rejected' : 'action_required';
    if (audit) {
      await applyAuditedMutation(
        admin,
        [{ op: 'update', table: 'contributor_linkedin_verifications', id, patch: { status, reviewer_feedback: input.reviewerNotes, reviewed_at: now, updated_at: now } }],
        {
          actor_id: audit.actorId, actor_email: audit.actorEmail, actor_role: audit.actorRole,
          action: 'admin_verification_decision', target_type: item.subjectType, target_id: item.subjectId,
          summary: `Verification review for ${item.subjectName} marked ${input.status}`, request_id: audit.requestId,
          metadata: { subjectType: item.subjectType, subjectId: item.subjectId, decision: input.status },
        },
      );
    } else {
      const { error } = await admin
        .from('contributor_linkedin_verifications')
        .update({ status, reviewer_feedback: input.reviewerNotes, reviewed_at: now })
        .eq('id', id);
      if (error) throw error;
    }
  } else if (item.subjectType === 'contributor_identity') {
    const status = input.status === 'verified' ? 'verified' : input.status === 'rejected' ? 'failed' : 'manual_review_required';
    if (audit) {
      await applyAuditedMutation(
        admin,
        [{ op: 'update', table: 'contributor_identity_verifications', id: item.subjectId, patch: { status, reviewer_message: input.reviewerNotes, last_updated_at: now, updated_at: now } }],
        {
          actor_id: audit.actorId, actor_email: audit.actorEmail, actor_role: audit.actorRole,
          action: 'admin_verification_decision', target_type: item.subjectType, target_id: item.subjectId,
          summary: `Verification review for ${item.subjectName} marked ${input.status}`, request_id: audit.requestId,
          metadata: { subjectType: item.subjectType, subjectId: item.subjectId, decision: input.status },
        },
      );
    } else {
      const { error } = await admin
        .from('contributor_identity_verifications')
        .update({ status, reviewer_message: input.reviewerNotes, last_updated_at: now })
        .eq('user_id', item.subjectId);
      if (error) throw error;
    }
  } else if (item.subjectType === 'company_organization') {
    const status = input.status === 'verified' ? 'verified' : input.status === 'rejected' ? 'action_required' : 'action_required';
    if (audit) {
      await applyAuditedMutation(
        admin,
        [{ op: 'update', table: 'organizations', id: item.subjectId, patch: { verification_status: status, updated_at: now } }],
        {
          actor_id: audit.actorId, actor_email: audit.actorEmail, actor_role: audit.actorRole,
          action: 'admin_verification_decision', target_type: item.subjectType, target_id: item.subjectId,
          summary: `Verification review for ${item.subjectName} marked ${input.status}`, request_id: audit.requestId,
          metadata: { organizationId: item.subjectId, subjectType: item.subjectType, subjectId: item.subjectId, decision: input.status },
        },
      );
    } else {
      const { error } = await admin.from('organizations').update({ verification_status: status }).eq('id', item.subjectId);
      if (error) throw error;
    }
  }
  return { ...item, status: input.status, reviewerNotes: input.reviewerNotes };
}

export async function listQuestionBank(): Promise<AdminQuestionBankItem[]> {
  const { data, error } = await adminClient().from('assessment_questions').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => ({
    id: String(r.id),
    domain: String(r.domain || ''),
    format: (['multiple_choice', 'written_critique', 'ai_comparison', 'fact_checking', 'coding', 'language'].includes(String(r.format)) ? String(r.format) : 'written_critique') as AdminQuestionBankItem['format'],
    difficulty: String(r.difficulty || 'foundational') as AdminQuestionBankItem['difficulty'],
    prompt: String(r.prompt || ''),
    rubricNotes: String(r.rubric_notes || ''),
    tags: arr(r.tags),
    status: ['draft', 'approved', 'archived'].includes(String(r.status)) ? String(r.status) as AdminQuestionBankItem['status'] : 'approved',
    updatedAt: iso(r.updated_at),
  }));
}

export async function listAdminAssessments(): Promise<AdminAssessmentDefinition[]> {
  const admin = adminClient();
  const { data, error } = await admin.from('assessments').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  const { data: questions } = await admin.from('assessment_questions').select('id, assessment_id');
  return ((data || []) as Row[]).map((a) => ({
    id: String(a.id),
    title: String(a.title),
    category: String(a.category || ''),
    version: String(a.version || '1.0'),
    passingScorePercent: Number(a.passing_score_percent || 70),
    timeLimitMinutes: a.time_limit_minutes === null ? null : Number(a.time_limit_minutes),
    status: String(a.status || 'draft') as AdminAssessmentDefinition['status'],
    questionIds: ((questions || []) as Row[]).filter((q) => q.assessment_id === a.id).map((q) => String(q.id)),
    updatedAt: iso(a.updated_at),
  }));
}

export async function listAuditLogs(rawFilters: AuditLogFilters = {}): Promise<AuditLogPage> {
  const filters = normalizeAuditFilters(rawFilters);
  const parseDate = (value?: string): string | null => {
    if (!value) return null;
    const time = Date.parse(value);
    return Number.isFinite(time) ? new Date(time).toISOString() : null;
  };
  const offset = (filters.page - 1) * filters.pageSize;
  const { data, error } = await adminClient().rpc('search_audit_logs', {
    p_q: filters.q ?? null,
    p_action: filters.action ?? null,
    p_actor: filters.actor ?? null,
    p_target: filters.target ?? null,
    p_target_type: filters.targetType ?? null,
    p_organization_id: filters.organizationId ?? null,
    p_from: parseDate(filters.from),
    p_to: parseDate(filters.to),
    p_limit: filters.pageSize,
    p_offset: offset,
  });
  if (error) throw error;
  const rows = (data || []) as Row[];
  const total = rows.length > 0 ? Number(rows[0].total_count ?? rows.length) : 0;
  const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
  const page = Math.min(filters.page, totalPages);
  return {
    logs: rows.map((r) => ({
      id: String(r.id),
      actorUid: r.actor_id ? String(r.actor_id) : '',
      actorEmail: String(r.actor_email || ''),
      actorRole: String(r.actor_role || '') as AdminAuditEvent['actorRole'],
      action: String(r.action),
      targetType: String(r.target_type || ''),
      targetId: String(r.target_id || ''),
      summary: String(r.summary || ''),
      requestId: String(r.request_id || ''),
      metadata: sanitizeAuditMetadata(r.metadata),
      createdAt: iso(r.created_at),
    })),
    total,
    page,
    pageSize: filters.pageSize,
    totalPages,
  };
}

export async function listDisputes(): Promise<AdminDisputeRecord[]> {
  const { data, error } = await adminClient().from('disputes').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return ((data || []) as Row[]).map((r) => ({
    id: String(r.id),
    reference: String(r.reference),
    category: String(r.category) as AdminDisputeRecord['category'],
    partiesSummary: String(r.parties_summary || ''),
    status: String(r.status) as AdminDisputeRecord['status'],
    summary: String(r.summary || ''),
    resolutionNotes: String(r.resolution_notes || ''),
    updatedAt: iso(r.updated_at),
  }));
}

export async function getPlatformSettings(): Promise<AdminPlatformSettings> {
  const admin = adminClient();
  let { data } = await admin.from('platform_settings').select('*').eq('id', 'global').maybeSingle<Row>();
  if (!data) {
    const { data: created, error } = await admin
      .from('platform_settings')
      .insert({ id: 'global' })
      .select('*')
      .single<Row>();
    if (error) throw error;
    data = created;
  }
  return {
    platformName: String(data.platform_name || 'OppSift'),
    operatingEntity: String(data.operating_entity || 'Orvantis Group LLC'),
    supportedCurrencies: arr(data.supported_currencies),
    supportedCountryCount: Number(data.supported_country_count || 140),
    defaultSamplingRatePercent: Number(data.default_sampling_rate_percent || 25),
    enforceTwoPersonReviewForEscalations: Boolean(data.enforce_two_person_review_for_escalations),
    previewRegistrationEnabledInDev: Boolean(data.preview_registration_enabled_in_dev),
    updatedAt: iso(data.updated_at),
  };
}

export async function updatePlatformSettings(
  input: { defaultSamplingRatePercent: number; enforceTwoPersonReviewForEscalations: boolean; supportedCurrencies: string[] },
  uid: string,
): Promise<AdminPlatformSettings> {
  await getPlatformSettings();
  const { error } = await adminClient()
    .from('platform_settings')
    .update({
      default_sampling_rate_percent: input.defaultSamplingRatePercent,
      enforce_two_person_review_for_escalations: input.enforceTwoPersonReviewForEscalations,
      supported_currencies: input.supportedCurrencies,
      updated_by: uid,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 'global');
  if (error) throw error;
  return getPlatformSettings();
}
