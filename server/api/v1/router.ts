import crypto from 'node:crypto';
import { z } from 'zod';
import express, { Response } from 'express';
import type {
  CompanyAnalyticsSummary,
  CompanyDataset,
  CompanyInvitationRecord,
  CompanyNotificationCategory,
  CompanyNotificationItem,
  CompanyOrganization,
  CompanyProject,
  CompanyTeamInvitation,
  CompanyUserPreferences,
  OrganizationMember,
  CompanyTaskBatch,
  CompanyQAReviewItem,
  ContributorPortfolio,
  PreviewSessionAccount,
} from '../../../src/types/platformExtended';
import type { Opportunity } from '../../../src/types/opportunity';
import type { SupportTicket } from '../../../src/types/contributorPlatform';
import {
  AuthenticatedRequest,
  issueSessionToken,
  requireAuth,
  requireCompanyPermission,
  requireRole,
} from '../../middleware/auth';
import { attachAuth } from '../../middleware/supabase-auth';
import {
  createRateLimiter,
  IS_PROD,
  requireNonProductionPreview,
} from '../../middleware/security';
import {
  defaultCompanyUserPreferences,
  getCompanyUserPreferences,
  getPlatformStore,
  resetPlatformStore,
  pushCompanyNotification,
  recordAuditEvent,
} from '../../repositories/devMemoryStore';
import { parseAndValidateOpportunitiesCsv } from '../../services/csvImporter';
import { buildMatchCandidateFromPortfolio } from '../../services/matchingService';
import { filterAuditLogsInMemory } from '../../services/auditLogQuery';
import { buildCompanyContributorProfile } from '../../services/companyTalentService';
import {
  adminAssessmentCreateSchema,
  adminCsvImportSchema,
  adminPlatformSettingsSchema,
  adminQuestionCreateSchema,
  adminVerificationDecisionSchema,
  companyInvitationCreateSchema,
  companyOnboardingSchema,
  companyPreferencesUpdateSchema,
  companyProjectCreateSchema,
  companyTeamInviteSchema,
  datasetCreateSchema,
  datasetUpdateSchema,
  isValidTimezone,
  onboardingCompletionErrors,
  projectInvitationRespondSchema,
  portfolioUpdateSchema,
  previewLoginSchema,
  previewRegisterSchema,
  qaReviewDecisionSchema,
} from '../../validators/schemas';
import { createPart5AdminCommercialRouter } from './commercialRouter';
import { createChunk5PersistentRouter } from './chunk5Router';
import { createPersistentSupabaseRouter } from './persistentRouter';

type CompanyStore = ReturnType<typeof getPlatformStore>;

function inDateRange(isoValue: string | null | undefined, from: Date | null, to: Date | null): boolean {
  if (!from && !to) return true;
  if (!isoValue) return false;
  const time = new Date(isoValue).getTime();
  if (Number.isNaN(time)) return false;
  if (from && time < from.getTime()) return false;
  if (to && time > to.getTime()) return false;
  return true;
}

function resolveAnalyticsRange(periodRaw: unknown, fromRaw: unknown, toRaw: unknown) {
  const period = typeof periodRaw === 'string' ? periodRaw : 'current';
  let from: Date | null = null;
  let to: Date | null = null;
  let label = 'Current period (last 30 days)';
  if (typeof fromRaw === 'string' && fromRaw || typeof toRaw === 'string' && toRaw) {
    const fromDate = typeof fromRaw === 'string' && fromRaw ? new Date(fromRaw) : null;
    let toDate = typeof toRaw === 'string' && toRaw ? new Date(toRaw) : null;
    if (fromDate && Number.isNaN(fromDate.getTime())) {
      return { error: 'Invalid from date.' };
    }
    if (toDate && Number.isNaN(toDate.getTime())) {
      return { error: 'Invalid to date.' };
    }
    if (toDate && typeof toRaw === 'string' && toRaw.length === 10) {
      toDate.setUTCHours(23, 59, 59, 999);
    }
    if (fromDate && toDate && fromDate > toDate) {
      return { error: 'The from date must not be after the to date.' };
    }
    from = fromDate;
    to = toDate;
    label = 'Custom range';
  } else if (period === 'previous') {
    to = new Date();
    to.setUTCDate(to.getUTCDate() - 30);
    from = new Date(to);
    from.setUTCDate(from.getUTCDate() - 30);
    label = 'Previous 30 days';
  } else if (period === 'all') {
    label = 'All recorded time';
  } else {
    to = new Date();
    from = new Date();
    from.setUTCDate(from.getUTCDate() - 30);
    label = 'Current period (last 30 days)';
  }
  return {
    from: from ? from.toISOString() : null,
    to: to ? to.toISOString() : null,
    label,
    fromDate: from,
    toDate: to,
  };
}

function buildCompanyAnalytics(
  store: CompanyStore,
  orgId: string,
  query: Record<string, unknown>,
): { error?: string; status?: number; summary?: CompanyAnalyticsSummary } {
  const range = resolveAnalyticsRange(query.period, query.from, query.to);
  if ('error' in range && range.error) return { error: range.error, status: 400 };
  const period = range as { from: string | null; to: string | null; label: string; fromDate: Date | null; toDate: Date | null };
  const projectId = typeof query.projectId === 'string' ? query.projectId.trim() : '';
  const status = typeof query.status === 'string' ? query.status.trim() : '';
  const domain = typeof query.domain === 'string' ? query.domain.trim().toLowerCase() : '';

  const orgProjects = Array.from(store.projectsById.values()).filter((p) => p.organizationId === orgId);
  if (projectId && !orgProjects.some((p) => p.id === projectId)) {
    return { error: 'Project not found in your organization.', status: 404 };
  }
  const scopedProjects = orgProjects.filter((p) => {
    if (projectId && p.id !== projectId) return false;
    if (status && p.status !== status) return false;
    if (domain && !p.domains.some((d) => d.toLowerCase().includes(domain))) return false;
    return true;
  });
  const scopedProjectIds = new Set(scopedProjects.map((p) => p.id));
  const filtersShape = Boolean(projectId || status || domain);

  const projectsInRange = scopedProjects.filter((p) => inDateRange(p.createdAt, period.fromDate, period.toDate));
  const tasks = Array.from(store.tasksById.values()).filter((t) => {
    const pid = String(t.projectId);
    if (!scopedProjectIds.has(pid)) return false;
    return inDateRange(String(t.createdAt || ''), period.fromDate, period.toDate);
  });
  const taskIds = new Set(tasks.map((t) => String(t.id)));
  const assignments = Array.from(store.companyTaskAssignments.values()).filter((a) => {
    if (a.organizationId !== orgId) return false;
    if (!scopedProjectIds.has(String(a.projectId)) && !taskIds.has(String(a.taskId))) return false;
    return inDateRange(String(a.updatedAt || a.assignedAt || ''), period.fromDate, period.toDate);
  });
  const submissions = Array.from(store.companyTaskSubmissions.values()).filter((s) => {
    if (s.organizationId !== orgId) return false;
    if (!scopedProjectIds.has(String(s.projectId)) && !taskIds.has(String(s.taskId))) return false;
    return inDateRange(String(s.submittedAt || s.updatedAt || ''), period.fromDate, period.toDate);
  });
  const submissionMap = new Map<string, Record<string, unknown>>();
  for (const s of submissions) submissionMap.set(String(s.id), s);

  const reviews = Array.from(store.qaReviewsById.values()).filter((r) => {
    if (!scopedProjectIds.has(r.projectId)) return false;
    return inDateRange(r.submittedAt, period.fromDate, period.toDate);
  });
  const datasets = Array.from(store.datasetsById.values()).filter((d) => {
    if (d.organizationId !== orgId) return false;
    if (filtersShape) {
      if (!d.projectId || !scopedProjectIds.has(d.projectId)) return false;
    }
    return inDateRange(d.createdAt, period.fromDate, period.toDate);
  });

  function reviewForSubmission(submission: Record<string, unknown>) {
    return Array.from(store.qaReviewsById.values())
      .filter(
        (r) =>
          r.submissionReference === String(submission.submissionReference) &&
          r.contributorUid === String(submission.contributorUid),
      )
      .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))[0];
  }

  let approvedDeliverables = 0;
  const completedTaskIds = new Set<string>();
  let submittedDeliverables = 0;
  for (const submission of submissions) {
    if (submission.status !== 'draft' || submission.submittedAt) submittedDeliverables += 1;
    const review = reviewForSubmission(submission);
    const effective = review
      ? review.status === 'approved'
        ? 'approved'
        : review.status === 'revision_requested'
          ? 'revision_required'
          : review.status === 'rejected'
            ? 'rejected'
            : 'awaiting_review'
      : String(submission.status || 'draft');
    if (effective === 'approved') {
      approvedDeliverables += 1;
      completedTaskIds.add(String(submission.taskId));
    }
  }

  const inProgressTaskIds = new Set(
    assignments
      .filter((a) => ['accepted', 'in_progress'].includes(String(a.status)))
      .map((a) => String(a.taskId)),
  );

  const statusOrder = ['draft', 'submitted', 'under_review', 'active', 'paused', 'completed', 'archived'];
  const projectsByStatus = statusOrder
    .map((s) => ({ status: s, count: projectsInRange.filter((p) => p.status === s).length }))
    .filter((row) => row.count > 0);
  const reviewStatuses: Array<[string, string]> = [
    ['approved', 'Approved'],
    ['pending_review', 'Pending review'],
    ['revision_requested', 'Revision requested'],
    ['rejected', 'Rejected'],
    ['escalated', 'Escalated'],
  ];
  const reviewDistribution = reviewStatuses.map(([value, label]) => ({
    status: value,
    label,
    count: reviews.filter((r) => r.status === value).length,
  }));

  const metrics = {
    projectsTotal: projectsInRange.length,
    projectsActive: projectsInRange.filter((p) => p.status === 'active').length,
    projectsCompleted: projectsInRange.filter((p) => p.status === 'completed').length,
    projectsByStatus,
    tasksCreated: tasks.length,
    tasksInProgress: inProgressTaskIds.size,
    tasksCompleted: completedTaskIds.size,
    contributorAssignments: assignments.length,
    submissionsTotal: submissions.length,
    submittedDeliverables,
    approvedDeliverables,
    pendingReviews: reviews.filter((r) => r.status === 'pending_review').length,
    revisionRequests: reviews.filter((r) => r.status === 'revision_requested').length,
    rejectedReviews: reviews.filter((r) => r.status === 'rejected').length,
    datasetsTotal: datasets.length,
    datasetsArchived: datasets.filter((d) => d.status === 'archived').length,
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
    summary: {
      period: { from: period.from, to: period.to, label: period.label },
      filters: { projectId, status, domain },
      hasData,
      metrics,
      reviewDistribution,
      filterOptions: {
        projects: orgProjects.map((p) => ({ id: p.id, title: p.title, status: p.status })),
        statuses: statusOrder.filter((s) => orgProjects.some((p) => p.status === s)),
        domains: Array.from(new Set(orgProjects.flatMap((p) => p.domains))).sort(),
      },
      financialNotice:
        'Billable activity and revenue are not shown because no payment provider or usage ledger is configured. Approval is not payment.',
    },
  };
}

export function createApiV1Router(sharedOpportunitiesCatalog: Opportunity[]) {
  const router = express.Router();
  const store = getPlatformStore(sharedOpportunitiesCatalog);

  router.use(attachAuth);

  // Enforce suspended preview accounts on every authenticated request.
  router.use((req: AuthenticatedRequest, res, next) => {
    if (req.auth?.isPreviewAccount) {
      const account = store.accounts.get(req.auth.uid);
      if (account?.accountStatus === 'suspended') {
        res.status(403).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'account_suspended', message: 'This account is suspended and cannot access the platform.' },
        });
        return;
      }
    }
    next();
  });

  // Block writes when the caller's organization is suspended (preview sessions).
  router.use((req: AuthenticatedRequest, res, next) => {
    if (req.auth?.authSource !== 'preview') { next(); return; }
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') { next(); return; }
    const orgId = req.auth?.organizationId;
    if (!orgId) { next(); return; }
    const org = store.organizationsById.get(orgId);
    if (org && (org.organizationStatus || org.status) === 'suspended') {
      res.status(403).json({
        ok: false,
        requestId: req.requestId,
        error: { code: 'organization_suspended', message: 'This organization is suspended and cannot perform this action.' },
      });
      return;
    }
    next();
  });

  // Persistent Supabase-backed workflows for verified Supabase sessions.
  // Development preview sessions fall through to the existing preview routes.
  router.use(createChunk5PersistentRouter());
  router.use(createPersistentSupabaseRouter());

  // Preview auth endpoints only run outside production. Keep the bucket generous
  // enough for browser suites that exercise many preview sessions per minute.
  const authRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 300,
    keyPrefix: 'v1_auth',
  });

  function sendValidationError(
    req: AuthenticatedRequest,
    res: Response,
    details: unknown,
  ) {
    res.status(400).json({
      ok: false,
      requestId: req.requestId,
      error: {
        code: 'validation_error',
        message: 'Please review the submitted fields and correct any invalid inputs.',
        details,
      },
    });
  }

  // =========================================================================
  // 1. AUTH & DEVELOPMENT PREVIEW SESSIONS (Disabled in Production Builds)
  // =========================================================================

  router.post(
    '/auth/preview/reset',
    requireNonProductionPreview,
    (req: AuthenticatedRequest, res) => {
      resetPlatformStore();
      res.json({ ok: true, requestId: req.requestId });
    },
  );

  router.post(
    '/auth/preview/login',
    authRateLimiter,
    requireNonProductionPreview,
    (req: AuthenticatedRequest, res) => {
      const parsed = previewLoginSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }

      const targetUid =
        parsed.data.role === 'contributor'
          ? 'dev-preview-contributor'
          : parsed.data.role === 'company'
            ? 'dev-preview-company'
            : 'dev-preview-admin';

      const account = store.accounts.get(targetUid);
      if (!account) {
        res.status(404).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'preview_not_found', message: 'Preview account unavailable.' },
        });
        return;
      }
      if (account.accountStatus === 'suspended') {
        res.status(403).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'account_suspended', message: 'This account is suspended and cannot access the platform.' },
        });
        return;
      }

      const token = issueSessionToken({
        uid: account.uid,
        email: account.email,
        displayName: account.displayName,
        role: account.role,
        countryCode: account.countryCode,
        organizationId: account.organizationId,
        organizationName: account.organizationName,
        teamRole: account.teamRole,
        isPreviewAccount: true,
      });

      recordAuditEvent(store, {
        actorUid: account.uid,
        actorEmail: account.email,
        actorRole: account.role,
        action: 'preview_login',
        targetType: 'session',
        targetId: account.uid,
        summary: `Entered development preview session as ${account.role}`,
        requestId: req.requestId,
      });

      res.json({ ok: true, requestId: req.requestId, token, account });
    },
  );

  router.post(
    '/auth/preview/register',
    authRateLimiter,
    requireNonProductionPreview,
    (req: AuthenticatedRequest, res) => {
      const parsed = previewRegisterSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }

      const { fullName, email, accountType, countryCode, organizationName } = parsed.data;
      const uid = `dev-reg-${crypto.randomBytes(4).toString('hex')}`;
      const now = new Date().toISOString();

      let orgId: string | undefined;
      let resolvedOrgName: string | undefined;

      if (accountType === 'company') {
        orgId = `org-dev-${crypto.randomBytes(4).toString('hex')}`;
        resolvedOrgName = organizationName?.trim() || `${fullName}'s Organization (Preview)`;
        const org: CompanyOrganization = {
          id: orgId,
          name: resolvedOrgName,
          legalEntityName: resolvedOrgName,
          industry: 'AI & Technology',
          website: '',
          country: countryCode,
          timezone: 'UTC',
          billingCurrency: 'USD',
          billingContactEmail: email,
          primaryRepresentative: fullName,
          verificationStatus: 'unverified',
          onboardingCompleted: false,
          onboardingStep: 1,
          projectGoals: [],
          domainFocus: [],
          preferredWorkforceSize: '',
          securityNotes: '',
          confidentialityAccepted: false,
          isPreviewRecord: true,
          updatedAt: now,
        };
        store.organizationsById.set(orgId, org);
        store.membersByOrgId.set(orgId, [
          {
            id: `mem-${crypto.randomBytes(3).toString('hex')}`,
            uid,
            fullName,
            email,
            role: 'owner',
            status: 'active',
            joinedAt: now,
          },
        ]);
        store.teamInvitesByOrgId.set(orgId, []);
        store.shortlistedByOrgId.set(orgId, new Set());
        store.invoicesByOrgId.set(orgId, []);
        store.supportTicketsByOrgId.set(orgId, []);
        store.notificationsByOrgId.set(orgId, [
          {
            id: `cn-${crypto.randomBytes(3).toString('hex')}`,
            category: 'system',
            title: 'Complete Organization Onboarding',
            body: 'Finish the 10-step company onboarding checklist before submitting live project requests.',
            href: '/company/onboarding',
            read: false,
            createdAt: now,
          },
        ]);
      } else {
        const slugBase = fullName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || 'contributor';
        const slug = `${slugBase}-${crypto.randomBytes(2).toString('hex')}`;
        const portfolio: ContributorPortfolio = {
          uid,
          slug,
          visibility: 'private',
          theme: 'clean_professional',
          allowCompanyEnquiries: false,
          fullName,
          headline: 'AI Training & Domain Contributor (Preview)',
          country: countryCode,
          timezone: 'UTC',
          languagesSummary: 'English',
          availabilityStatus: 'available_now',
          executiveBio: '',
          valueProposition: '',
          focusAreas: [],
          domainTags: [],
          aiWorkflowExperience: [],
          toolsAndTechnologies: [],
          verifiedBadges: [],
          skillsPassport: [],
          languageMatrix: [
            {
              language: 'English',
              reading: 'Proficient',
              writing: 'Proficient',
              speaking: 'Proficient',
              domainFluency: 'General',
            },
          ],
          experienceTimeline: [],
          caseStudies: [],
          workSamples: [],
          publications: [],
          education: [],
          certifications: [],
          assessmentHighlights: [],
          externalLinks: [],
          downloads: [],
          preferredEngagementModels: ['Hourly', 'Task-based'],
          weeklyCapacity: '10–20 hours / week',
          profileViewsCount: null,
          updatedAt: now,
          isPreviewRecord: true,
        };
        store.portfoliosByUid.set(uid, portfolio);
      }

      const account: PreviewSessionAccount = {
        uid,
        email,
        displayName: fullName,
        role: accountType,
        accountStatus: 'active',
        countryCode,
        organizationId: orgId,
        organizationName: resolvedOrgName,
        teamRole: accountType === 'company' ? 'owner' : undefined,
        isPreviewAccount: true,
        createdAt: now,
      };
      store.accounts.set(uid, account);

      const token = issueSessionToken({
        uid: account.uid,
        email: account.email,
        displayName: account.displayName,
        role: account.role,
        countryCode: account.countryCode,
        organizationId: account.organizationId,
        organizationName: account.organizationName,
        teamRole: account.teamRole,
        isPreviewAccount: true,
      });

      recordAuditEvent(store, {
        actorUid: account.uid,
        actorEmail: account.email,
        actorRole: account.role,
        action: 'preview_register',
        targetType: 'account',
        targetId: account.uid,
        summary: `Registered temporary ${accountType} preview account`,
        requestId: req.requestId,
      });

      res.status(201).json({ ok: true, requestId: req.requestId, token, account });
    },
  );

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      account: {
        uid: req.auth!.uid,
        email: req.auth!.email,
        displayName: req.auth!.displayName,
        role: req.auth!.role,
        countryCode: req.auth!.countryCode,
        organizationId: req.auth!.organizationId,
        organizationName: req.auth!.organizationName,
        teamRole: req.auth!.teamRole,
        ...(req.auth!.organizationMemberships
          ? { organizationMemberships: req.auth!.organizationMemberships }
          : {}),
        isPreviewAccount: req.auth!.isPreviewAccount,
      },
    });
  });

  // =========================================================================
  // 2. CONTRIBUTOR PORTFOLIO & PUBLIC TALENT PROFILES
  // =========================================================================

  router.get('/portfolios/public/:slug', (req: AuthenticatedRequest, res) => {
    const slug = (req.params.slug || '').trim().toLowerCase();
    const portfolio = Array.from(store.portfoliosByUid.values()).find(
      (p) => p.slug === slug,
    );

    if (!portfolio || portfolio.visibility === 'private') {
      res.status(404).json({
        ok: false,
        requestId: req.requestId,
        error: { code: 'not_found', message: 'Public portfolio not found or set to private.' },
      });
      return;
    }

    // Increment view counter safely (no personal viewer tracking)
    portfolio.profileViewsCount = (portfolio.profileViewsCount || 0) + 1;

    // Strip any private email or government data before public serialization
    const publicSafe = {
      ...portfolio,
      // Explicitly zero sensitive identifiers
      uid: undefined,
    };

    res.json({ ok: true, requestId: req.requestId, portfolio: publicSafe });
  });

  router.get(
    '/portfolios/me',
    requireAuth,
    requireRole('contributor', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      let portfolio = store.portfoliosByUid.get(uid);
      if (!portfolio && !IS_PROD) {
        portfolio = {
          uid,
          slug: `contributor-${uid.slice(-6)}`,
          visibility: 'private',
          theme: 'clean_professional',
          allowCompanyEnquiries: false,
          fullName: req.auth!.displayName,
          headline: 'OppSift Contributor',
          country: req.auth!.countryCode || 'Global',
          timezone: 'UTC',
          languagesSummary: 'English',
          availabilityStatus: 'available_now',
          executiveBio: '',
          valueProposition: '',
          focusAreas: [],
          domainTags: [],
          aiWorkflowExperience: [],
          toolsAndTechnologies: [],
          verifiedBadges: [],
          skillsPassport: [],
          languageMatrix: [],
          experienceTimeline: [],
          caseStudies: [],
          workSamples: [],
          publications: [],
          education: [],
          certifications: [],
          assessmentHighlights: [],
          externalLinks: [],
          downloads: [],
          preferredEngagementModels: [],
          weeklyCapacity: '',
          profileViewsCount: null,
          updatedAt: new Date().toISOString(),
          isPreviewRecord: req.auth!.isPreviewAccount,
        };
        store.portfoliosByUid.set(uid, portfolio);
      }

      if (!portfolio) {
        res.status(404).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'not_found', message: 'Portfolio not initialized.' },
        });
        return;
      }

      res.json({ ok: true, requestId: req.requestId, portfolio });
    },
  );

  router.put(
    '/portfolios/me',
    requireAuth,
    requireRole('contributor', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const parsed = portfolioUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }

      const existing = store.portfoliosByUid.get(req.auth!.uid);
      if (!existing) {
        res.status(404).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'not_found', message: 'Portfolio record unavailable.' },
        });
        return;
      }

      if (parsed.data.slug && parsed.data.slug !== existing.slug) {
        const collision = Array.from(store.portfoliosByUid.values()).some(
          (p) => p.slug === parsed.data.slug && p.uid !== existing.uid,
        );
        if (collision) {
          res.status(409).json({
            ok: false,
            requestId: req.requestId,
            error: {
              code: 'slug_taken',
              message: 'That custom portfolio slug is already assigned.',
            },
          });
          return;
        }
      }

      // Preserve server-owned verified skills & verified badges; only merge self-declared skills
      const serverVerifiedSkills = existing.skillsPassport.filter(
        (s) => s.source !== 'self_declared',
      );
      const nextSkills = parsed.data.skillsPassport
        ? [...serverVerifiedSkills, ...parsed.data.skillsPassport]
        : existing.skillsPassport;

      const updated: ContributorPortfolio = {
        ...existing,
        ...parsed.data,
        skillsPassport: nextSkills,
        verifiedBadges: existing.verifiedBadges,
        assessmentHighlights: existing.assessmentHighlights,
        updatedAt: new Date().toISOString(),
      };

      store.portfoliosByUid.set(existing.uid, updated);
      res.json({ ok: true, requestId: req.requestId, portfolio: updated });
    },
  );

  // =========================================================================
  // 3. COMPANY WORKSPACE, MULTI-TENANT ORG, PROJECTS, TALENT, QA, DATASETS, BILLING
  // =========================================================================

  router.get(
    '/companies/organization',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId || '';
      const org = store.organizationsById.get(orgId);
      if (!org) {
        res.status(404).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'org_not_found', message: 'Organization not found.' },
        });
        return;
      }
      res.json({
        ok: true,
        requestId: req.requestId,
        organization: org,
        members: store.membersByOrgId.get(orgId) || [],
        invitations: store.teamInvitesByOrgId.get(orgId) || [],
      });
    },
  );

  router.put(
    '/companies/onboarding',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const parsed = companyOnboardingSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      const orgId = req.auth!.organizationId!;
      const existing = store.organizationsById.get(orgId);
      if (!existing) {
        res.status(404).json({ ok: false, error: { code: 'org_not_found', message: 'Organization missing.' } });
        return;
      }

      if (parsed.data.onboardingCompleted) {
        const missing = onboardingCompletionErrors(parsed.data);
        if (missing.length > 0) {
          res.status(400).json({
            ok: false,
            requestId: req.requestId,
            error: {
              code: 'onboarding_incomplete',
              message: `Complete all required onboarding steps before submitting: ${missing.join(', ')}.`,
            },
          });
          return;
        }
      }

      const nextStatus =
        parsed.data.onboardingCompleted && existing.verificationStatus === 'unverified'
          ? 'pending_review'
          : existing.verificationStatus;

      const updated: CompanyOrganization = {
        ...existing,
        ...parsed.data,
        verificationStatus: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      store.organizationsById.set(orgId, updated);

      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_onboarding_updated',
        targetType: 'organization',
        targetId: orgId,
        summary: `Updated company onboarding (step ${updated.onboardingStep}/10, completed=${updated.onboardingCompleted})`,
        requestId: req.requestId,
      });

      res.json({ ok: true, requestId: req.requestId, organization: updated });
    },
  );

  router.post(
    '/companies/team/invitations',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    (req: AuthenticatedRequest, res, next) => {
      next('route');
    },
  );

  router.get(
    '/companies/projects',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const items = Array.from(store.projectsById.values()).filter(
        (p) => p.organizationId === orgId,
      );
      res.json({ ok: true, requestId: req.requestId, projects: items });
    },
  );

  router.post(
    '/companies/projects',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const parsed = companyProjectCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }

      if (
        parsed.data.startDate &&
        parsed.data.endDate &&
        Date.parse(parsed.data.endDate) < Date.parse(parsed.data.startDate)
      ) {
        res.status(400).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'validation_error', message: 'Project end date must be on or after the start date.' },
        });
        return;
      }

      const orgId = req.auth!.organizationId!;
      const org = store.organizationsById.get(orgId);
      if (!org) {
        res.status(404).json({ ok: false, error: { code: 'org_not_found', message: 'Organization not found.' } });
        return;
      }

      if (
        parsed.data.submitAction === 'submit' &&
        (!parsed.data.confidentialityAgreed || !parsed.data.ipTermsAgreed)
      ) {
        res.status(400).json({
          ok: false,
          requestId: req.requestId,
          error: {
            code: 'terms_required',
            message: 'Confidentiality and deliverable IP terms must be accepted before submitting.',
          },
        });
        return;
      }

      const id = `proj-${crypto.randomBytes(4).toString('hex')}`;
      const now = new Date().toISOString();
      const d = parsed.data;

      const calculatedBudgetCap =
        d.rateAmount !== null
          ? d.compensationModel === 'hourly'
            ? Number((d.rateAmount * d.estimatedHoursTotal).toFixed(2))
            : Number((d.rateAmount * d.estimatedTaskCount).toFixed(2))
          : null;

      // Never auto-activate without review; submitted projects enter 'submitted' status
      const status = d.submitAction === 'submit' ? 'submitted' : 'draft';

      const created: CompanyProject = {
        id,
        organizationId: orgId,
        organizationName: org.name,
        title: d.title,
        shortDescription: d.shortDescription,
        workflowType: d.workflowType as CompanyProject['workflowType'],
        domains: d.domains,
        requiredSkills: d.requiredSkills,
        requiredLanguages: d.requiredLanguages,
        eligibleCountries: d.eligibleCountries,
        experienceLevel: d.experienceLevel,
        identityVerificationRequired: d.identityVerificationRequired,
        linkedInVerificationRequired: d.linkedInVerificationRequired,
        assessmentRequired: d.assessmentRequired,
        dataTypes: d.dataTypes,
        datasetId: d.datasetId ?? null,
        targetContributorCount: d.targetContributorCount,
        visibility: d.visibility,
        startDate: d.startDate,
        endDate: d.endDate,
        expectedWeeklyHours: d.expectedWeeklyHours,
        milestones: d.milestones.map((m) => ({
          ...m,
          status: m.status || 'pending',
        })),
        compensationModel: d.compensationModel,
        rateAmount: d.rateAmount,
        currency: d.currency,
        estimatedTaskCount: d.estimatedTaskCount,
        estimatedHoursTotal: d.estimatedHoursTotal,
        calculatedBudgetCap,
        qualityMode: d.qualityMode,
        samplingPercentage: d.samplingPercentage,
        rubricCriteria: d.rubricCriteria,
        confidentialityAgreed: d.confidentialityAgreed,
        ipTermsAgreed: d.ipTermsAgreed,
        status,
        createdAt: now,
        updatedAt: now,
        isPreviewRecord: req.auth!.isPreviewAccount,
      };

      store.projectsById.set(id, created);

      const batch: CompanyTaskBatch = {
        id: `batch-${crypto.randomBytes(3).toString('hex')}`,
        projectId: id,
        title: `${d.title} — Initial Calibration Batch`,
        totalItems: d.estimatedTaskCount || 10,
        completedItems: 0,
        inReviewItems: 0,
        status: 'draft',
        createdAt: now,
      };
      store.taskBatchesById.set(batch.id, batch);

      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_project_created',
        targetType: 'project',
        targetId: id,
        summary: `Created project "${created.title}" with status "${status}"`,
        requestId: req.requestId,
      });

      res.status(201).json({ ok: true, requestId: req.requestId, project: created });
    },
  );

  router.patch(
    '/companies/projects/:projectId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const existing = store.projectsById.get(req.params.projectId);
      if (!existing) {
        res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Project not found.' } });
        return;
      }
      if (existing.organizationId !== orgId && req.auth!.role !== 'admin') {
        res.status(403).json({
          ok: false,
          error: { code: 'forbidden_tenant', message: 'Cannot modify a project owned by another organization.' },
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const title =
        typeof body?.title === 'string' && body.title.trim().length >= 3
          ? body.title.trim()
          : existing.title;
      const shortDescription =
        typeof body?.shortDescription === 'string' && body.shortDescription.trim().length >= 10
          ? body.shortDescription.trim()
          : existing.shortDescription;
      const qualityMode =
        body?.qualityMode === 'single_review' ||
        body?.qualityMode === 'double_review' ||
        body?.qualityMode === 'multiple_review' ||
        body?.qualityMode === 'consensus' ||
        body?.qualityMode === 'escalation'
          ? body.qualityMode
          : existing.qualityMode;
      const samplingPercentage =
        typeof body?.samplingPercentage === 'number' &&
        body.samplingPercentage >= 5 &&
        body.samplingPercentage <= 100
          ? body.samplingPercentage
          : existing.samplingPercentage;
      const visibility =
        body?.visibility === 'public' ||
        body?.visibility === 'invite_only' ||
        body?.visibility === 'qualified_pool'
          ? body.visibility
          : existing.visibility;
      const COMPANY_PROJECT_TRANSITIONS: Record<string, string[]> = {
        draft: ['submitted'],
        submitted: ['draft'],
        active: ['paused'],
        paused: ['active'],
      };
      let nextStatus = existing.status;
      if (typeof body?.status === 'string' && body.status !== existing.status) {
        const requested = String(body.status);
        if (!(COMPANY_PROJECT_TRANSITIONS[existing.status] || []).includes(requested)) {
          res.status(409).json({
            ok: false,
            requestId: req.requestId,
            error: {
              code: 'invalid_transition',
              message: `Project status cannot change from ${existing.status} to ${requested}.`,
            },
          });
          return;
        }
        if (requested === 'submitted' && (!existing.confidentialityAgreed || !existing.ipTermsAgreed)) {
          res.status(400).json({
            ok: false,
            requestId: req.requestId,
            error: {
              code: 'terms_required',
              message: 'Confidentiality and deliverable IP terms must be accepted before submitting.',
            },
          });
          return;
        }
        nextStatus = requested as CompanyProject['status'];
      }

      const updated: CompanyProject = {
        ...existing,
        title,
        shortDescription,
        qualityMode,
        samplingPercentage,
        visibility,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      store.projectsById.set(existing.id, updated);
      if (nextStatus !== existing.status) {
        pushCompanyNotification(store, existing.organizationId, {
          category: 'project',
          title: `Project status changed to ${nextStatus.replace(/_/g, ' ')}`,
          body: `"${updated.title}" moved from ${existing.status.replace(/_/g, ' ')} to ${nextStatus.replace(/_/g, ' ')}.`,
          href: `/company/projects/${updated.id}`,
          eventKey: `project:${updated.id}:${nextStatus}:${updated.updatedAt}`,
        });
      }
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_project_updated',
        targetType: 'project',
        targetId: existing.id,
        summary: `Updated project "${updated.title}"`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, project: updated });
    },
  );

  router.get(
    '/companies/talent',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const skill = typeof req.query.skill === 'string' ? req.query.skill.trim().toLowerCase() : '';
      const domain = typeof req.query.domain === 'string' ? req.query.domain.trim().toLowerCase() : '';
      const availability =
        typeof req.query.availability === 'string' ? req.query.availability.trim() : '';
      const country = typeof req.query.country === 'string' ? req.query.country.trim().toLowerCase() : '';
      const page = Math.max(1, Number(req.query.page || 1) || 1);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize || 6) || 6));
      const project = projectId ? store.projectsById.get(projectId) || null : null;

      if (project && project.organizationId !== orgId) {
        res.status(403).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'forbidden_tenant', message: 'Project belongs to another organization.' },
        });
        return;
      }

      const shortlistedUids = store.shortlistedByOrgId.get(orgId) || new Set<string>();
      const invitedMap = new Map<string, string[]>();
      for (const inv of store.projectInvitations) {
        const current = invitedMap.get(inv.contributorUid) || [];
        invitedMap.set(inv.contributorUid, [...current, inv.projectId]);
      }

      const visiblePortfolios = Array.from(store.portfoliosByUid.values()).filter(
        (p) => p.visibility !== 'private',
      );

      const candidates = visiblePortfolios
        .map((p) =>
          buildMatchCandidateFromPortfolio(p, project, {
            shortlistedUids,
            invitedProjectIdsByUid: invitedMap,
          }),
        )
        .filter((c) => {
          if (q) {
            const hay = [c.displayName, c.headline, c.country, ...c.skills, ...c.languages]
              .join(' ')
              .toLowerCase();
            if (!hay.includes(q)) return false;
          }
          if (skill && !c.skills.some((s) => s.toLowerCase() === skill || s.toLowerCase().includes(skill))) {
            return false;
          }
          if (domain && !(c.domains || []).some((d) => d.toLowerCase().includes(domain))) {
            return false;
          }
          if (availability && c.availabilityStatus !== availability) return false;
          if (country && !c.country.toLowerCase().includes(country)) return false;
          return true;
        });

      const total = candidates.length;
      const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
      const start = (page - 1) * pageSize;
      const pageItems = candidates.slice(start, start + pageSize);

      res.json({
        ok: true,
        requestId: req.requestId,
        candidates: pageItems,
        total,
        page,
        pageSize,
        totalPages,
        filterOptions: {
          skills: Array.from(new Set(visiblePortfolios.flatMap((p) => p.skillsPassport.map((s) => s.skillName)))).sort(),
          domains: Array.from(new Set(visiblePortfolios.flatMap((p) => p.domainTags))).sort(),
          availabilities: Array.from(new Set(visiblePortfolios.map((p) => p.availabilityStatus))).sort(),
          countries: Array.from(new Set(visiblePortfolios.map((p) => p.country).filter(Boolean))).sort(),
        },
        invitations: store.projectInvitations.filter((inv) => {
          const proj = store.projectsById.get(inv.projectId);
          return proj?.organizationId === orgId;
        }),
      });
    },
  );

  router.post(
    '/companies/talent/:contributorUid/shortlist',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const uid = req.params.contributorUid;
      const set = store.shortlistedByOrgId.get(orgId) || new Set<string>();
      let shortlisted = false;
      if (set.has(uid)) {
        set.delete(uid);
        shortlisted = false;
      } else {
        set.add(uid);
        shortlisted = true;
      }
      store.shortlistedByOrgId.set(orgId, set);
      res.json({ ok: true, requestId: req.requestId, shortlisted });
    },
  );

  router.get(
    '/companies/invitations',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const invitations = store.projectInvitations.filter((inv) => {
        const project = store.projectsById.get(inv.projectId);
        return project?.organizationId === orgId;
      });
      res.json({ ok: true, requestId: req.requestId, invitations });
    },
  );

  router.post(
    '/companies/invitations',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const parsed = companyInvitationCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      const orgId = req.auth!.organizationId!;
      const project = store.projectsById.get(parsed.data.projectId);
      if (!project || project.organizationId !== orgId) {
        res.status(404).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'not_found', message: 'Project not found in your organization.' },
        });
        return;
      }
      const target = store.portfoliosByUid.get(parsed.data.contributorUid);
      if (!target || target.visibility === 'private') {
        res.status(404).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'not_found', message: 'Contributor profile not found.' },
        });
        return;
      }
      if (!target.allowCompanyEnquiries) {
        res.status(403).json({
          ok: false,
          requestId: req.requestId,
          error: {
            code: 'enquiries_disabled',
            message: 'This contributor does not accept company invitations.',
          },
        });
        return;
      }
      if (
        store.projectInvitations.some(
          (inv) =>
            inv.projectId === project.id &&
            inv.contributorUid === target.uid &&
            inv.status === 'sent',
        )
      ) {
        res.status(409).json({
          ok: false,
          requestId: req.requestId,
          error: {
            code: 'duplicate_invitation',
            message: 'A pending invitation already exists for this contributor and project.',
          },
        });
        return;
      }

      const invitation: CompanyInvitationRecord = {
        id: `cinv-${crypto.randomBytes(4).toString('hex')}`,
        projectId: project.id,
        projectTitle: project.title,
        contributorUid: target.uid,
        contributorName: target.fullName,
        message: parsed.data.message,
        status: 'sent',
        sentAt: new Date().toISOString(),
      };
      store.projectInvitations.unshift(invitation);
      pushCompanyNotification(store, orgId, {
        category: 'talent',
        title: 'Contributor invitation sent',
        body: `${invitation.contributorName} was invited to "${project.title}".`,
        href: '/company/invitations',
        eventKey: `invitation-created:${invitation.id}`,
      });
      res.status(201).json({
        ok: true,
        requestId: req.requestId,
        invitation,
        emailDeliveryConfigured: false,
      });
    },
  );

  router.post(
    '/companies/invitations/:invitationId/cancel',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const invitation = store.projectInvitations.find((inv) => inv.id === req.params.invitationId);
      const project = invitation ? store.projectsById.get(invitation.projectId) : null;
      if (!invitation || !project || project.organizationId !== orgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Invitation not found.' } });
        return;
      }
      if (invitation.status !== 'sent') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Only pending invitations can be cancelled.' } });
        return;
      }
      invitation.status = 'withdrawn';
      pushCompanyNotification(store, orgId, {
        category: 'talent',
        title: 'Contributor invitation cancelled',
        body: `The invitation for ${invitation.contributorName} on "${project.title}" was cancelled.`,
        href: '/company/invitations',
        eventKey: `invitation-cancelled:${invitation.id}`,
      });
      res.json({ ok: true, requestId: req.requestId, invitation });
    },
  );

  router.post(
    '/companies/invitations/:invitationId/resend',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const invitation = store.projectInvitations.find((inv) => inv.id === req.params.invitationId);
      const project = invitation ? store.projectsById.get(invitation.projectId) : null;
      if (!invitation || !project || project.organizationId !== orgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Invitation not found.' } });
        return;
      }
      if (invitation.status !== 'sent') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Only pending invitations can be resent.' } });
        return;
      }
      invitation.sentAt = new Date().toISOString();
      res.json({
        ok: true,
        requestId: req.requestId,
        invitation,
        emailDeliveryConfigured: false,
        notice: 'External email delivery is not configured. The invitation stays available in the contributor workspace.',
      });
    },
  );

  // In-memory preview task authoring (development preview sessions only).
  router.post(
    '/companies/tasks/batches',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const body = (req.body || {}) as Record<string, unknown>;
      const projectId = typeof body.projectId === 'string' ? body.projectId : '';
      const project = store.projectsById.get(projectId);
      if (!project || project.organizationId !== orgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Project not found in your organization.' } });
        return;
      }
      if (project.status === 'archived' || project.status === 'completed') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'project_inactive', message: 'Task batches cannot be created for archived or completed projects.' } });
        return;
      }
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (title.length < 3) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Batch title is too short.' } });
        return;
      }
      const totalItems = typeof body.totalItems === 'number' && Number.isFinite(body.totalItems) ? Math.max(0, Math.trunc(body.totalItems)) : 0;
      const id = `batch-${crypto.randomBytes(4).toString('hex')}`;
      const batch: CompanyTaskBatch = {
        id,
        projectId: project.id,
        title,
        totalItems,
        completedItems: 0,
        inReviewItems: 0,
        status: 'draft',
        createdAt: new Date().toISOString(),
      };
      store.taskBatchesById.set(id, batch);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_task_batch_created',
        targetType: 'task_batch',
        targetId: id,
        summary: `Created task batch "${title}"`,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, batch });
    },
  );

  router.get(
    '/companies/talent/:contributorUid',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const portfolio = store.portfoliosByUid.get(req.params.contributorUid);
      const profile = buildCompanyContributorProfile(portfolio);
      if (!profile) {
        res.status(404).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'not_found', message: 'Contributor profile is unavailable.' },
        });
        return;
      }
      res.json({ ok: true, requestId: req.requestId, profile });
    },
  );

  router.get(
    '/companies/tasks',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const orgProjectIds = new Set(
        Array.from(store.projectsById.values())
          .filter((p) => p.organizationId === orgId)
          .map((p) => p.id),
      );
      const tasks = Array.from(store.tasksById.values()).filter((t) =>
        orgProjectIds.has(String(t.projectId)),
      );
      res.json({ ok: true, requestId: req.requestId, tasks });
    },
  );

  router.post(
    '/companies/tasks',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const body = req.body as Record<string, unknown>;
      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      if (title.length < 3) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Task title is too short.' } });
        return;
      }
      const projectId = typeof body?.projectId === 'string' ? body.projectId : '';
      const project = store.projectsById.get(projectId);
      if (!project || project.organizationId !== orgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Project not found in your organization.' } });
        return;
      }
      if (project.status === 'archived' || project.status === 'completed') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'project_inactive', message: 'Tasks cannot be created for archived or completed projects.' } });
        return;
      }
      let batchId = typeof body?.batchId === 'string' && body.batchId ? body.batchId : null;
      if (batchId) {
        const batch = store.taskBatchesById.get(batchId);
        if (!batch || batch.projectId !== project.id) {
          res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_batch', message: 'Task batch does not belong to this project.' } });
          return;
        }
      } else {
        const firstBatch = Array.from(store.taskBatchesById.values()).find(
          (b) => b.projectId === project.id,
        );
        batchId = firstBatch ? firstBatch.id : null;
      }
      const id = `task-${crypto.randomBytes(4).toString('hex')}`;
      const instructions = Array.isArray(body?.instructions)
        ? body.instructions.map((x) => String(x))
        : typeof body?.instructions === 'string' && body.instructions.trim()
          ? [String(body.instructions).trim()]
          : [];
      const requiredSkills = Array.isArray(body?.requiredSkills)
        ? body.requiredSkills.map((x) => String(x))
        : typeof body?.requiredSkills === 'string'
          ? String(body.requiredSkills).split(',').map((s) => s.trim()).filter(Boolean)
          : [];
      const task = {
        id,
        projectId: project.id,
        batchId,
        title,
        status: 'draft',
        requiredSkills,
        instructions,
        createdAt: new Date().toISOString(),
      };
      store.tasksById.set(id, task);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_task_created',
        targetType: 'task',
        targetId: id,
        summary: `Created draft task "${title}"`,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, task });
    },
  );

  router.patch(
    '/companies/tasks/:taskId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const task = store.tasksById.get(req.params.taskId);
      if (!task) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Task not found.' } });
        return;
      }
      const project = store.projectsById.get(String(task.projectId));
      if (!project || project.organizationId !== orgId) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_tenant', message: 'Unauthorized organization task.' } });
        return;
      }
      const body = req.body as Record<string, unknown>;
      if (typeof body?.title === 'string' && body.title.trim().length >= 3) {
        task.title = body.title.trim();
      }
      if (typeof body?.status === 'string') {
        const allowed: Record<string, string[]> = { draft: ['published', 'archived'], published: ['archived'], archived: [] };
        const current = String(task.status);
        const next = String(body.status);
        if (allowed[current]?.includes(next)) {
          task.status = next;
          pushCompanyNotification(store, orgId, {
            category: 'project',
            title: `Task ${next}`,
            body: `Task "${String(task.title)}" is now ${next}.`,
            href: '/company/tasks',
            eventKey: `task-status:${String(task.id)}:${next}:${Date.now()}`,
          });
        } else {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: `Invalid task transition ${current} -> ${next}.` } });
          return;
        }
      }
      store.tasksById.set(task.id as string, task);
      res.json({ ok: true, requestId: req.requestId, task });
    },
  );

  router.post(
    '/companies/tasks/:taskId/assign',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const task = store.tasksById.get(req.params.taskId);
      if (!task) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Task not found.' } });
        return;
      }
      const project = store.projectsById.get(String(task.projectId));
      if (!project || project.organizationId !== orgId) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_tenant', message: 'Unauthorized organization task.' } });
        return;
      }
      if (task.status !== 'published') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Only published tasks can be assigned.' } });
        return;
      }
      const body = req.body as Record<string, unknown>;
      const contributorId = typeof body?.contributorId === 'string' ? body.contributorId : '';
      const portfolio = store.portfoliosByUid.get(contributorId);
      if (!portfolio) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'contributor_not_found', message: 'Contributor account not found.' } });
        return;
      }
      const now = new Date().toISOString();
      const assignmentKey = `${task.id}:${contributorId}`;
      const assignment = {
        id: `assign-${crypto.randomBytes(4).toString('hex')}`,
        taskId: task.id,
        contributorUid: contributorId,
        organizationId: orgId,
        projectId: project.id,
        status: 'available',
        assignedAt: now,
        updatedAt: now,
      };
      store.companyTaskAssignments.set(assignmentKey, assignment);
      pushCompanyNotification(store, orgId, {
        category: 'project',
        title: 'Task assigned to contributor',
        body: `"${String(task.title)}" was assigned to ${portfolio.fullName}.`,
        href: '/company/tasks',
        eventKey: `task-assigned:${assignment.id}`,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, assignment: { id: assignment.id, taskId: task.id, contributorId, status: assignment.status } });
    },
  );

  // Development-preview cross-role task visibility for assigned company tasks.
  function buildContributorTask(task: Record<string, unknown>) {
    const project = store.projectsById.get(String(task.projectId));
    return {
      id: String(task.id),
      projectId: String(task.projectId),
      projectTitle: String(project?.title || 'Company Project'),
      title: String(task.title || 'Assigned Task'),
      format: 'written_response_generation',
      instructions: Array.isArray(task.instructions) ? task.instructions.map(String) : [],
      requiredSkills: Array.isArray(task.requiredSkills) ? task.requiredSkills.map(String) : [],
      compensationModel: 'task_based',
      compensationRate: null,
      currency: String(project?.currency || 'USD'),
      qualityCriteria: [],
      estimatedMinutes: null,
      deadlineAt: null,
      submissionExpectations: [],
      supportingMaterial: [],
      isPracticeExercise: false,
      payload: {},
    };
  }

  function latestReviewForSubmission(submission: Record<string, unknown>, uid: string) {
    return Array.from(store.qaReviewsById.values())
      .filter((r) => r.submissionReference === submission.submissionReference && r.contributorUid === uid)
      .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))[0];
  }

  function mappedSubmissionStatus(submission: Record<string, unknown>, uid: string) {
    if (submission.status === 'draft') return 'draft';
    const review = latestReviewForSubmission(submission, uid);
    if (!review) return String(submission.status || 'draft');
    if (review.status === 'approved') return 'approved';
    if (review.status === 'revision_requested') return 'revision_required';
    if (review.status === 'rejected') return 'rejected';
    return 'awaiting_review';
  }

  function mappedSubmissionFeedback(submission: Record<string, unknown>, uid: string) {
    const review = latestReviewForSubmission(submission, uid);
    if (review && review.reviewerNotes) return String(review.reviewerNotes);
    return submission.reviewerFeedback ? String(submission.reviewerFeedback) : null;
  }

  router.get(
    '/contributor/tasks',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      const assignments = Array.from(store.companyTaskAssignments.values()).filter(
        (a) => a.contributorUid === uid,
      );
      const items = assignments
        .map((a) => {
          const task = store.tasksById.get(String(a.taskId));
          if (!task) return null;
          const project = store.projectsById.get(String(task.projectId));
          if (!project || project.organizationId !== a.organizationId) return null;
          return {
            task: buildContributorTask(task),
            assignment: {
              taskId: String(a.taskId),
              contributorUid: uid,
              status: String(a.status || 'available'),
              acceptedAt: a.status === 'accepted' ? String(a.updatedAt) : null,
              updatedAt: String(a.updatedAt),
            },
          };
        })
        .filter(Boolean);
      res.json({ ok: true, requestId: req.requestId, tasks: items });
    },
  );

  router.get(
    '/contributor/tasks/:taskId',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      const assignment = store.companyTaskAssignments.get(`${req.params.taskId}:${uid}`);
      if (!assignment) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden', message: 'Task is not assigned to this contributor.' } });
        return;
      }
      const task = store.tasksById.get(req.params.taskId);
      if (!task) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Task not found.' } });
        return;
      }
      const project = store.projectsById.get(String(task.projectId));
      if (!project || project.organizationId !== assignment.organizationId) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_tenant', message: 'Unauthorized task.' } });
        return;
      }
      res.json({
        ok: true,
        requestId: req.requestId,
        task: buildContributorTask(task),
        assignment: {
          taskId: String(assignment.taskId),
          contributorUid: uid,
          status: String(assignment.status || 'available'),
          acceptedAt: assignment.status === 'accepted' ? String(assignment.updatedAt) : null,
          updatedAt: String(assignment.updatedAt),
        },
      });
    },
  );

  router.post(
    '/contributor/tasks/:taskId/accept',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      const key = `${req.params.taskId}:${uid}`;
      const assignment = store.companyTaskAssignments.get(key);
      if (!assignment) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden', message: 'Task is not assigned to this contributor.' } });
        return;
      }
      const now = new Date().toISOString();
      const updated = { ...assignment, status: 'accepted', updatedAt: now };
      store.companyTaskAssignments.set(key, updated);
      res.json({ ok: true, requestId: req.requestId, assignment: { taskId: req.params.taskId, contributorUid: uid, status: 'accepted', acceptedAt: now, updatedAt: now } });
    },
  );

  router.post(
    '/contributor/tasks/:taskId/draft',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      const key = `${req.params.taskId}:${uid}`;
      const assignment = store.companyTaskAssignments.get(key);
      if (!assignment) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden', message: 'Task is not assigned to this contributor.' } });
        return;
      }
      const task = store.tasksById.get(req.params.taskId);
      if (!task) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Task not found.' } });
        return;
      }
      const project = store.projectsById.get(String(task.projectId));
      const body = (req.body || {}) as Record<string, unknown>;
      const payload = (body.responsePayload && typeof body.responsePayload === 'object') ? body.responsePayload as Record<string, unknown> : {};
      const now = new Date().toISOString();
      const submissionId = `sub-${crypto.randomBytes(4).toString('hex')}`;
      // Reuse existing submission for this task/contributor if present
      const existing = Array.from(store.companyTaskSubmissions.values()).find(
        (s) => s.taskId === req.params.taskId && s.contributorUid === uid,
      );
      if (existing) {
        const effective = mappedSubmissionStatus(existing, uid);
        if (effective !== 'draft' && effective !== 'revision_required') {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'This submission is locked while under review or after a final decision.' } });
          return;
        }
      }
      const submission = existing
        ? { ...existing, responsePayload: payload, status: 'draft', updatedAt: now }
        : {
            id: submissionId,
            taskId: req.params.taskId,
            contributorUid: uid,
            organizationId: assignment.organizationId,
            projectId: String(task.projectId),
            taskTitle: String(task.title || 'Assigned Task'),
            projectTitle: String(project?.title || 'Company Project'),
            submissionReference: `ASN-${req.params.taskId.slice(-4).toUpperCase()}`,
            responsePayload: payload,
            status: 'draft',
            reviewerFeedback: null,
            submittedAt: null,
            updatedAt: now,
          };
      store.companyTaskSubmissions.set(String(submission.id), submission);
      const updatedAssignment = { ...assignment, status: 'in_progress', updatedAt: now };
      store.companyTaskAssignments.set(key, updatedAssignment);
      res.json({ ok: true, requestId: req.requestId, submission });
    },
  );

  router.post(
    '/contributor/tasks/:taskId/submit',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      const key = `${req.params.taskId}:${uid}`;
      const assignment = store.companyTaskAssignments.get(key);
      if (!assignment) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden', message: 'Task is not assigned to this contributor.' } });
        return;
      }
      const task = store.tasksById.get(req.params.taskId);
      if (!task) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Task not found.' } });
        return;
      }
      const project = store.projectsById.get(String(task.projectId));
      const body = (req.body || {}) as Record<string, unknown>;
      const payload = (body.responsePayload && typeof body.responsePayload === 'object') ? body.responsePayload as Record<string, unknown> : {};
      const now = new Date().toISOString();
      const existing = Array.from(store.companyTaskSubmissions.values()).find(
        (s) => s.taskId === req.params.taskId && s.contributorUid === uid,
      );
      let version = 1;
      let submissionReference = `ASN-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      if (existing) {
        const effective = mappedSubmissionStatus(existing, uid);
        if (effective !== 'draft' && effective !== 'revision_required') {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'This submission is locked while under review or after a final decision.' } });
          return;
        }
        version = Number(existing.version || 1) + (effective === 'revision_required' ? 1 : 0);
        submissionReference = version > 1
          ? `${String(existing.submissionReference).split('-v')[0]}-v${version}`
          : String(existing.submissionReference);
      }
      const submission = existing
        ? { ...existing, version, submissionReference, responsePayload: payload, status: 'awaiting_review', submittedAt: now, updatedAt: now }
        : {
            id: `sub-${crypto.randomBytes(4).toString('hex')}`,
            taskId: req.params.taskId,
            contributorUid: uid,
            organizationId: assignment.organizationId,
            projectId: String(task.projectId),
            taskTitle: String(task.title || 'Assigned Task'),
            projectTitle: String(project?.title || 'Company Project'),
            submissionReference,
            version,
            responsePayload: payload,
            status: 'awaiting_review',
            reviewerFeedback: null,
            submittedAt: now,
            updatedAt: now,
          };
      store.companyTaskSubmissions.set(String(submission.id), submission);
      const updatedAssignment = { ...assignment, status: 'awaiting_review', updatedAt: now };
      store.companyTaskAssignments.set(key, updatedAssignment);

      // Create a company QA review item so existing quality workflow can review it.
      const contributorAccount = store.accounts.get(uid);
      const reviewId = `rev-${crypto.randomBytes(4).toString('hex')}`;
      const review = {
        id: reviewId,
        taskId: req.params.taskId,
        projectId: String(task.projectId),
        projectTitle: String(project?.title || 'Company Project'),
        taskTitle: String(task.title || 'Assigned Task'),
        submissionReference: String(submission.submissionReference),
        contributorUid: uid,
        contributorName: String(contributorAccount?.displayName || 'Contributor'),
        submittedAt: now,
        qualityMode: 'single_review',
        status: 'pending_review',
        rubricScores: {},
        reviewerUid: null,
        reviewerNotes: '',
        responseExcerpt: JSON.stringify(payload).slice(0, 2000),
        isPreviewRecord: true,
      };
      store.qaReviewsById.set(reviewId, review as CompanyQAReviewItem);
      pushCompanyNotification(store, String(assignment.organizationId), {
        category: 'quality',
        title: 'New deliverable submitted',
        body: `${String(contributorAccount?.displayName || 'A contributor')} submitted "${String(task.title)}" for review.`,
        href: '/company/quality',
        eventKey: `submission:${String(submission.id)}:v${version}`,
      });

      res.status(201).json({ ok: true, requestId: req.requestId, submission, reviewId });
    },
  );

  router.get(
    '/contributor/tasks/:taskId/submission',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      const submission = Array.from(store.companyTaskSubmissions.values())
        .filter((s) => s.taskId === req.params.taskId && s.contributorUid === uid)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
      if (!submission) {
        res.json({ ok: true, requestId: req.requestId, submission: null });
        return;
      }
      const review = latestReviewForSubmission(submission, uid);
      res.json({
        ok: true,
        requestId: req.requestId,
        submission: {
          ...submission,
          status: mappedSubmissionStatus(submission, uid),
          reviewerFeedback: mappedSubmissionFeedback(submission, uid),
        },
        review: review || null,
      });
    },
  );

  router.get(
    '/contributor/submissions',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      const submissions = Array.from(store.companyTaskSubmissions.values())
        .filter((s) => s.contributorUid === uid)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .map((s) => ({
          ...s,
          status: mappedSubmissionStatus(s, uid),
          reviewerFeedback: mappedSubmissionFeedback(s, uid),
          isPracticeExercise: false,
        }));
      res.json({ ok: true, requestId: req.requestId, submissions });
    },
  );

  router.get(
    '/contributor/invitations',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const uid = req.auth!.uid;
      const invitations = store.projectInvitations
        .filter((inv) => {
          if (inv.contributorUid !== uid) return false;
          const project = store.projectsById.get(inv.projectId);
          return Boolean(project && project.organizationId);
        })
        .map((inv) => {
          const project = store.projectsById.get(inv.projectId);
          return {
            id: inv.id,
            projectId: inv.projectId,
            projectTitle: project?.title || inv.projectTitle,
            organizationName: project?.organizationName || 'OppSift Company',
            message: inv.message,
            status: inv.status === 'sent' ? 'pending' : inv.status === 'withdrawn' ? 'expired' : inv.status,
            invitedAt: inv.sentAt,
            expiresAt: null,
            emailDeliveryConfigured: false,
          };
        });
      res.json({ ok: true, requestId: req.requestId, invitations });
    },
  );

  router.post(
    '/contributor/invitations/:invitationId/respond',
    requireAuth,
    requireRole('contributor'),
    (req: AuthenticatedRequest, res) => {
      const parsed = projectInvitationRespondSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      const uid = req.auth!.uid;
      const invitation = store.projectInvitations.find((inv) => inv.id === req.params.invitationId);
      if (!invitation || invitation.contributorUid !== uid) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Invitation not found.' } });
        return;
      }
      if (invitation.status !== 'sent') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'This invitation is no longer pending.' } });
        return;
      }
      invitation.status = parsed.data.action === 'accept' ? 'accepted' : 'declined';
      // Accepting an invitation never grants task access. Task assignment stays a separate company operation.
      const project = store.projectsById.get(invitation.projectId);
      if (project) {
        pushCompanyNotification(store, project.organizationId, {
          category: 'talent',
          title: invitation.status === 'accepted' ? 'Invitation accepted' : 'Invitation declined',
          body: `${invitation.contributorName} ${invitation.status} the invitation to "${project.title}".`,
          href: '/company/invitations',
          eventKey: `invitation-response:${invitation.id}:${invitation.status}`,
        });
      }
      res.json({
        ok: true,
        requestId: req.requestId,
        invitation: {
          id: invitation.id,
          projectId: invitation.projectId,
          projectTitle: project?.title || invitation.projectTitle,
          organizationName: project?.organizationName || 'OppSift Company',
          message: invitation.message,
          status: invitation.status,
          invitedAt: invitation.sentAt,
          expiresAt: null,
        },
      });
    },
  );

  router.get(
    '/companies/tasks/:taskId/submissions',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const task = store.tasksById.get(req.params.taskId);
      if (!task) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Task not found.' } });
        return;
      }
      const project = store.projectsById.get(String(task.projectId));
      if (!project || project.organizationId !== orgId) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_tenant', message: 'Unauthorized organization task.' } });
        return;
      }
      const submissions = Array.from(store.companyTaskSubmissions.values()).filter((s) => s.taskId === req.params.taskId);
      res.json({ ok: true, requestId: req.requestId, submissions });
    },
  );

  // In-memory preview organization settings and team management.
  router.patch(
    '/companies/settings',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const org = store.organizationsById.get(orgId);
      if (!org) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'org_not_found', message: 'Organization not found.' } });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const updated: CompanyOrganization = { ...org, updatedAt: new Date().toISOString() };
      const stringFields: Array<[keyof CompanyOrganization, string]> = [
        ['name', 'name'],
        ['legalEntityName', 'legalEntityName'],
        ['industry', 'industry'],
        ['website', 'website'],
        ['country', 'country'],
        ['timezone', 'timezone'],
        ['primaryRepresentative', 'primaryRepresentative'],
        ['securityNotes', 'securityNotes'],
        ['preferredWorkforceSize', 'preferredWorkforceSize'],
      ];
      for (const [bodyKey, orgKey] of stringFields) {
        if (typeof body[bodyKey] === 'string') {
          const value = String(body[bodyKey]).trim();
          if (bodyKey === 'name' && value.length > 0 && value.length < 2) {
            res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Organization name is too short.' } });
            return;
          }
          if (bodyKey === 'website' && value && !/^https?:\/\//i.test(value)) {
            res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Website must be a valid URL.' } });
            return;
          }
          (updated as unknown as Record<string, unknown>)[orgKey] = value;
        }
      }
      if (Array.isArray(body.projectGoals)) updated.projectGoals = body.projectGoals.map((x) => String(x));
      if (Array.isArray(body.domainFocus)) updated.domainFocus = body.domainFocus.map((x) => String(x));
      store.organizationsById.set(orgId, updated);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_settings_updated',
        targetType: 'organization',
        targetId: orgId,
        summary: `Updated organization settings for "${updated.name}"`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, organization: updated });
    },
  );

  router.patch(
    '/companies/team/members/:memberId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const members = store.membersByOrgId.get(orgId) || [];
      const member = members.find((m) => m.id === req.params.memberId);
      if (!member) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Organization member not found.' } });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      if (member.uid === req.auth!.uid && (body.role !== undefined || body.status !== undefined)) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'separation_of_duties', message: 'You cannot change your own organization role or status.' } });
        return;
      }
      const validRoles = ['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer'];
      const validStatuses = ['active', 'suspended'];
      if (body.role !== undefined && !validRoles.includes(String(body.role))) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Invalid member role.' } });
        return;
      }
      if (body.status !== undefined && !validStatuses.includes(String(body.status))) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Invalid member status.' } });
        return;
      }
      if (member.role === 'owner' && body.role !== undefined && body.role !== 'owner') {
        const activeOwners = members.filter((m) => m.role === 'owner' && m.status === 'active').length;
        if (activeOwners <= 1) {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'last_owner', message: 'An organization must keep at least one active owner.' } });
          return;
        }
      }
      if (body.role !== undefined) member.role = String(body.role) as OrganizationMember['role'];
      if (body.status !== undefined) member.status = String(body.status) as OrganizationMember['status'];
      store.membersByOrgId.set(orgId, members);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_member_updated',
        targetType: 'organization_member',
        targetId: member.id,
        summary: `Updated organization member role/status to ${member.role}/${member.status}`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, member });
    },
  );

  router.delete(
    '/companies/team/members/:memberId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const members = store.membersByOrgId.get(orgId) || [];
      const member = members.find((m) => m.id === req.params.memberId);
      if (!member) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Organization member not found.' } });
        return;
      }
      if (member.uid === req.auth!.uid) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'separation_of_duties', message: 'You cannot remove yourself from the organization.' } });
        return;
      }
      if (member.role === 'owner') {
        const activeOwners = members.filter((m) => m.role === 'owner' && m.status === 'active').length;
        if (activeOwners <= 1) {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'last_owner', message: 'An organization must keep at least one active owner.' } });
          return;
        }
      }
      const next = members.filter((m) => m.id !== req.params.memberId);
      store.membersByOrgId.set(orgId, next);
      recordAuditEvent(store, { actorUid: req.auth!.uid, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'company_member_removed', targetType: 'organization_member', targetId: req.params.memberId, summary: `Removed organization member ${req.params.memberId}`, requestId: req.requestId });
      res.json({ ok: true, requestId: req.requestId, id: req.params.memberId, removed: true });
    },
  );

  router.post(
    '/companies/team/members/:memberId/transfer-ownership',
    requireAuth,
    requireCompanyPermission(['owner']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const members = store.membersByOrgId.get(orgId) || [];
      const target = members.find((m) => m.id === req.params.memberId);
      if (!target) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Organization member not found.' } });
        return;
      }
      if (target.status !== 'active') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_status', message: 'Target member must be active.' } });
        return;
      }
      target.role = 'owner';
      // demote actor if owner and not same target
      if (target.uid !== req.auth!.uid) {
        const actorMember = members.find((m) => m.uid === req.auth!.uid);
        if (actorMember && actorMember.role === 'owner') {
          const activeOwners = members.filter((m) => m.role === 'owner' && m.status === 'active').length;
          if (activeOwners > 1) actorMember.role = 'admin';
        }
      }
      store.membersByOrgId.set(orgId, members);
      recordAuditEvent(store, { actorUid: req.auth!.uid, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'company_ownership_transferred', targetType: 'organization_member', targetId: req.params.memberId, summary: `Transferred ownership to member ${req.params.memberId}`, requestId: req.requestId });
      res.json({ ok: true, requestId: req.requestId, targetMemberId: req.params.memberId, transferred: true });
    },
  );

  router.post(
    '/companies/team/invitations',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const parsed = companyTeamInviteSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      const orgId = req.auth!.organizationId!;
      const existingInvites = store.teamInvitesByOrgId.get(orgId) || [];
      if (existingInvites.some((i) => i.email.toLowerCase() === parsed.data.email.toLowerCase() && i.status === 'pending')) {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'duplicate_invitation', message: 'A pending invitation already exists for this email.' } });
        return;
      }
      const members = store.membersByOrgId.get(orgId) || [];
      if (members.some((m) => m.email.toLowerCase() === parsed.data.email.toLowerCase())) {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'duplicate_member', message: 'This email already belongs to an organization member.' } });
        return;
      }
      const invite: CompanyTeamInvitation = {
        id: `tinv-${crypto.randomBytes(4).toString('hex')}`,
        email: parsed.data.email,
        role: parsed.data.role,
        invitedBy: req.auth!.displayName,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      store.teamInvitesByOrgId.set(orgId, [invite, ...existingInvites]);
      pushCompanyNotification(store, orgId, {
        category: 'system',
        title: 'Team invitation sent',
        body: `A team invitation was sent to ${invite.email} as ${invite.role.replace(/_/g, ' ')}.`,
        href: '/company/team',
        eventKey: `team-invitation:${invite.id}`,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, invitation: invite });
    },
  );

  router.post(
    '/companies/team/invitations/:invitationId/revoke',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const invites = store.teamInvitesByOrgId.get(orgId) || [];
      const invite = invites.find((i) => i.id === req.params.invitationId);
      if (!invite) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Invitation not found.' } });
        return;
      }
      if (invite.status !== 'pending') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Only pending invitations can be revoked.' } });
        return;
      }
      invite.status = 'revoked';
      store.teamInvitesByOrgId.set(orgId, invites);
      res.json({ ok: true, requestId: req.requestId, invitation: invite });
    },
  );

  router.post(
    '/companies/team/invitations/:invitationId/accept',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      let foundOrgId: string | null = null;
      let invite: CompanyTeamInvitation | null = null;
      for (const [id, invites] of store.teamInvitesByOrgId.entries()) {
        const candidate = invites.find((i) => i.id === req.params.invitationId);
        if (candidate) { foundOrgId = id; invite = candidate; break; }
      }
      if (!invite || !foundOrgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Invitation not found.' } });
        return;
      }
      if (invite.status !== 'pending') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Invitation is no longer pending.' } });
        return;
      }
      if (invite.email.toLowerCase() !== req.auth!.email.toLowerCase()) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'invitation_email_mismatch', message: 'This invitation belongs to a different email address.' } });
        return;
      }
      invite.status = 'accepted';
      const members = store.membersByOrgId.get(foundOrgId) || [];
      let joinedMemberId: string | null = null;
      if (!members.some((m) => m.uid === req.auth!.uid)) {
        const joinedMember: OrganizationMember = {
          id: `mem-${crypto.randomBytes(4).toString('hex')}`,
          uid: req.auth!.uid,
          fullName: req.auth!.displayName,
          email: req.auth!.email,
          role: invite.role as OrganizationMember['role'],
          status: 'active',
          joinedAt: new Date().toISOString(),
        };
        members.push(joinedMember);
        joinedMemberId = joinedMember.id;
        store.membersByOrgId.set(foundOrgId, members);
      }
      pushCompanyNotification(store, foundOrgId, {
        category: 'system',
        title: 'Team member joined',
        body: `${req.auth!.displayName} accepted the team invitation as ${invite.role.replace(/_/g, ' ')}.`,
        href: '/company/team',
        eventKey: `team-member-joined:${joinedMemberId || invite.id}`,
      });
      res.json({ ok: true, requestId: req.requestId, organizationId: foundOrgId, role: invite.role, organization: store.organizationsById.get(foundOrgId) || null });
    },
  );

  router.get(
    '/companies/workspace',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const orgProjectIds = new Set(
        Array.from(store.projectsById.values())
          .filter((p) => p.organizationId === orgId)
          .map((p) => p.id),
      );
      const batches = Array.from(store.taskBatchesById.values()).filter((b) =>
        orgProjectIds.has(b.projectId),
      );
      const qaReviews = Array.from(store.qaReviewsById.values()).filter((r) =>
        orgProjectIds.has(r.projectId),
      );
      const tasks = Array.from(store.tasksById.values()).filter((t) =>
        orgProjectIds.has(String(t.projectId)),
      );
      const assignments = Array.from(store.companyTaskAssignments.values()).filter(
        (a) => a.organizationId === orgId,
      );
      const submissions = Array.from(store.companyTaskSubmissions.values()).filter(
        (s) => s.organizationId === orgId,
      );
      res.json({
        ok: true,
        requestId: req.requestId,
        batches,
        qaReviews,
        tasks,
        assignments,
        submissions,
      });
    },
  );

  router.post(
    '/companies/quality/:reviewId/decision',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer']),
    (req: AuthenticatedRequest, res) => {
      const parsed = qaReviewDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      const review = store.qaReviewsById.get(req.params.reviewId);
      if (!review) {
        res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Review item not found.' } });
        return;
      }
      const project = store.projectsById.get(review.projectId);
      if (!project || project.organizationId !== req.auth!.organizationId) {
        res.status(403).json({ ok: false, error: { code: 'forbidden_tenant', message: 'Unauthorized organization review.' } });
        return;
      }
      // Enforce zero self-approval
      if (review.contributorUid === req.auth!.uid) {
        res.status(403).json({
          ok: false,
          requestId: req.requestId,
          error: {
            code: 'self_approval_forbidden',
            message: 'Contributors cannot approve or finalize their own submissions.',
          },
        });
        return;
      }

      const updated = {
        ...review,
        status: parsed.data.status,
        reviewerNotes: parsed.data.reviewerNotes,
        rubricScores: parsed.data.rubricScores,
        reviewerUid: req.auth!.uid,
      };
      store.qaReviewsById.set(review.id, updated);

      // Keep the contributor assignment in sync with the QA decision so the
      // contributor can resubmit after a revision request or see approval.
      if (review.taskId) {
        const assignmentKey = `${review.taskId}:${review.contributorUid}`;
        const existingAssignment = store.companyTaskAssignments.get(assignmentKey);
        if (existingAssignment) {
          const assignmentStatus =
            parsed.data.status === 'approved'
              ? 'approved'
              : parsed.data.status === 'revision_requested'
                ? 'revision_required'
                : parsed.data.status === 'rejected'
                  ? 'revision_required'
                  : 'awaiting_review';
          store.companyTaskAssignments.set(assignmentKey, {
            ...existingAssignment,
            status: assignmentStatus,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      pushCompanyNotification(store, project.organizationId, {
        category: 'quality',
        title: `Submission marked ${parsed.data.status.replace(/_/g, ' ')}`,
        body: `Submission ${review.submissionReference} for "${review.taskTitle}" was marked ${parsed.data.status.replace(/_/g, ' ')}.`,
        href: '/company/quality',
        eventKey: `review-decision:${review.id}:${parsed.data.status}`,
      });

      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'qa_review_decision',
        targetType: 'submission_review',
        targetId: review.id,
        summary: `Marked submission ${review.submissionReference} as ${parsed.data.status}`,
        requestId: req.requestId,
      });

      res.json({ ok: true, requestId: req.requestId, review: updated });
    },
  );

  router.get(
    '/companies/datasets',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : '';
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'created_desc';
      const page = Math.max(1, Number(req.query.page || 1) || 1);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize || 10) || 10));
      const orgProjects = Array.from(store.projectsById.values()).filter(
        (p) => p.organizationId === orgId,
      );
      const all = Array.from(store.datasetsById.values()).filter(
        (d) => d.organizationId === orgId,
      );
      const filtered = all.filter((d) => {
        if (q) {
          const hay = [d.name, d.schemaSummary, d.piiRedactionPolicy, d.projectTitle, ...d.dataTypes]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (projectId && d.projectId !== projectId) return false;
        if (status && d.status !== status) return false;
        return true;
      });
      const sorted = [...filtered].sort((a, b) => {
        if (sort === 'created_asc') return a.createdAt.localeCompare(b.createdAt);
        if (sort === 'name_asc') return a.name.localeCompare(b.name);
        if (sort === 'name_desc') return b.name.localeCompare(a.name);
        if (sort === 'items_desc') return b.itemCount - a.itemCount;
        return b.createdAt.localeCompare(a.createdAt);
      });
      const total = sorted.length;
      const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
      const start = (page - 1) * pageSize;
      res.json({
        ok: true,
        requestId: req.requestId,
        datasets: sorted.slice(start, start + pageSize),
        total,
        page,
        pageSize,
        totalPages,
        filterOptions: {
          projects: orgProjects.map((p) => ({ id: p.id, title: p.title })),
          statuses: ['registered_metadata', 'schema_validated', 'archived'],
        },
        storage: {
          configured: false,
          fileUploadsAvailable: false,
          structuredContentAvailable: false,
          notice:
            'Dataset records store metadata only. Cloud file storage is not configured, so files cannot be uploaded or downloaded.',
        },
      });
    },
  );

  router.get(
    '/companies/datasets/:datasetId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const dataset = store.datasetsById.get(req.params.datasetId);
      if (!dataset || dataset.organizationId !== orgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Dataset not found in your organization.' } });
        return;
      }
      res.json({
        ok: true,
        requestId: req.requestId,
        dataset,
        storage: {
          configured: false,
          fileUploadsAvailable: false,
          structuredContentAvailable: false,
          notice:
            'Dataset records store metadata only. Cloud file storage is not configured, so files cannot be uploaded or downloaded.',
        },
      });
    },
  );

  router.post(
    '/companies/datasets',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const parsed = datasetCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      const orgId = req.auth!.organizationId!;
      const project = parsed.data.projectId
        ? store.projectsById.get(parsed.data.projectId)
        : null;
      if (parsed.data.projectId && !project) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Project not found in your organization.' } });
        return;
      }
      if (project && project.organizationId !== orgId) {
        res.status(403).json({ ok: false, error: { code: 'forbidden_tenant', message: 'Invalid project association.' } });
        return;
      }

      const id = `ds-${crypto.randomBytes(4).toString('hex')}`;
      const now = new Date().toISOString();
      const dataset: CompanyDataset = {
        id,
        organizationId: orgId,
        name: parsed.data.name,
        projectId: parsed.data.projectId,
        projectTitle: project?.title || 'Unassigned Dataset Inventory',
        dataTypes: parsed.data.dataTypes,
        schemaSummary: parsed.data.schemaSummary,
        itemCount: parsed.data.itemCount,
        version: 'v1.0',
        retentionDays: parsed.data.retentionDays,
        piiRedactionPolicy: parsed.data.piiRedactionPolicy,
        status: 'registered_metadata',
        createdAt: now,
        updatedAt: now,
        isPreviewRecord: req.auth!.isPreviewAccount,
      };
      store.datasetsById.set(id, dataset);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_dataset_created',
        targetType: 'company_dataset',
        targetId: id,
        summary: `Registered dataset metadata "${dataset.name}"`,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, dataset });
    },
  );

  router.patch(
    '/companies/datasets/:datasetId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    (req: AuthenticatedRequest, res) => {
      const parsed = datasetUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      const orgId = req.auth!.organizationId!;
      const existing = store.datasetsById.get(req.params.datasetId);
      if (!existing || existing.organizationId !== orgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Dataset not found in your organization.' } });
        return;
      }
      if (existing.status === 'archived') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Archived datasets are read-only.' } });
        return;
      }
      const patch = parsed.data;
      if (patch.status === 'schema_validated' && existing.status !== 'registered_metadata') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: `Dataset cannot move from ${existing.status} to schema_validated.` } });
        return;
      }
      let project: CompanyProject | null = null;
      if (patch.projectId) {
        project = store.projectsById.get(patch.projectId) || null;
        if (!project) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Project not found in your organization.' } });
          return;
        }
        if (project.organizationId !== orgId) {
          res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_tenant', message: 'Invalid project association.' } });
          return;
        }
      } else if (patch.projectId === null) {
        project = null;
      } else if (existing.projectId) {
        project = store.projectsById.get(existing.projectId) || null;
      }
      const updated: CompanyDataset = {
        ...existing,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.projectId !== undefined
          ? {
              projectId: patch.projectId,
              projectTitle: project?.title || 'Unassigned Dataset Inventory',
            }
          : {}),
        ...(patch.dataTypes !== undefined ? { dataTypes: patch.dataTypes } : {}),
        ...(patch.schemaSummary !== undefined ? { schemaSummary: patch.schemaSummary } : {}),
        ...(patch.itemCount !== undefined ? { itemCount: patch.itemCount } : {}),
        ...(patch.retentionDays !== undefined ? { retentionDays: patch.retentionDays } : {}),
        ...(patch.piiRedactionPolicy !== undefined
          ? { piiRedactionPolicy: patch.piiRedactionPolicy }
          : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        updatedAt: new Date().toISOString(),
      };
      store.datasetsById.set(updated.id, updated);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_dataset_updated',
        targetType: 'company_dataset',
        targetId: updated.id,
        summary: `Updated dataset "${updated.name}"`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, dataset: updated });
    },
  );

  router.get(
    '/companies/analytics',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const result = buildCompanyAnalytics(store, req.auth!.organizationId!, req.query as Record<string, unknown>);
      if (!result.summary) {
        res.status(result.status || 400).json({
          ok: false,
          requestId: req.requestId,
          error: { code: result.status === 404 ? 'not_found' : 'validation_error', message: result.error || 'Invalid analytics filters.' },
        });
        return;
      }
      res.json({ ok: true, requestId: req.requestId, summary: result.summary });
    },
  );

  router.get(
    '/companies/billing',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'billing_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const org = store.organizationsById.get(orgId);
      const projects = Array.from(store.projectsById.values()).filter(
        (p) => p.organizationId === orgId,
      );
      const totalEstimatedCap = projects.reduce(
        (acc, p) => acc + (p.calculatedBudgetCap || 0),
        0,
      );
      res.json({
        ok: true,
        requestId: req.requestId,
        billingSummary: {
          currency: org?.billingCurrency || 'USD',
          billingContactEmail: org?.billingContactEmail || '',
          paymentProviderConfigured: false,
          totalEstimatedBudgetCap: totalEstimatedCap,
          invoices: store.invoicesByOrgId.get(orgId) || [],
          transactions: [],
        },
      });
    },
  );

  // In-memory preview billing settings.
  router.patch(
    '/companies/billing/settings',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'billing_manager']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const org = store.organizationsById.get(orgId);
      if (!org) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'org_not_found', message: 'Organization not found.' } });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const updated: CompanyOrganization = { ...org, updatedAt: new Date().toISOString() };
      if (typeof body.billingContactEmail === 'string') {
        const value = String(body.billingContactEmail).trim();
        if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Billing contact email is invalid.' } });
          return;
        }
        updated.billingContactEmail = value;
      }
      if (typeof body.billingCurrency === 'string') {
        const allowed = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'];
        if (!allowed.includes(String(body.billingCurrency))) {
          res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Unsupported billing currency.' } });
          return;
        }
        updated.billingCurrency = String(body.billingCurrency);
      }
      if (typeof body.invoiceNotes === 'string') {
        updated.securityNotes = String(body.invoiceNotes).trim();
      }
      store.organizationsById.set(orgId, updated);
      res.json({ ok: true, requestId: req.requestId, organization: updated });
    },
  );

  function companyNotificationsView(orgId: string, uid: string, query: Record<string, unknown>) {
    const prefs = getCompanyUserPreferences(store, uid);
    const all = store.notificationsByOrgId.get(orgId) || [];
    const prefsVisible = prefs.inAppNotifications
      ? all.filter((n) => prefs.notificationCategories[n.category] !== false)
      : [];
    const category = typeof query.category === 'string' ? query.category : '';
    const unreadOnly = query.filter === 'unread' || query.unread === 'true';
    const filtered = prefsVisible.filter((n) => {
      if (category && n.category !== category) return false;
      if (unreadOnly && n.read) return false;
      return true;
    });
    const page = Math.max(1, Number(query.page || 1) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize || 10) || 10));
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

  router.get(
    '/companies/notifications',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      res.json({
        ok: true,
        requestId: req.requestId,
        ...companyNotificationsView(orgId, req.auth!.uid, req.query as Record<string, unknown>),
      });
    },
  );

  router.post(
    '/companies/notifications/read-all',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const list = store.notificationsByOrgId.get(orgId) || [];
      let updated = 0;
      for (const item of list) {
        if (!item.read) {
          item.read = true;
          updated += 1;
        }
      }
      store.notificationsByOrgId.set(orgId, list);
      res.json({ ok: true, requestId: req.requestId, updated, unreadCount: 0 });
    },
  );

  router.post(
    '/companies/notifications/:notificationId/read',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const list = store.notificationsByOrgId.get(orgId) || [];
      const item = list.find((n) => n.id === req.params.notificationId);
      if (!item) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Notification not found in your organization.' } });
        return;
      }
      item.read = true;
      store.notificationsByOrgId.set(orgId, list);
      const view = companyNotificationsView(orgId, req.auth!.uid, {});
      res.json({ ok: true, requestId: req.requestId, notification: item, unreadCount: view.unreadCount });
    },
  );

  router.get(
    '/companies/preferences',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      if (typeof req.query.userId === 'string' && req.query.userId && req.query.userId !== req.auth!.uid) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_preference_owner', message: 'You can only view your own preferences.' } });
        return;
      }
      const org = store.organizationsById.get(orgId) || null;
      const role = req.auth!.teamRole || 'viewer';
      res.json({
        ok: true,
        requestId: req.requestId,
        preferences: getCompanyUserPreferences(store, req.auth!.uid),
        organization: org
          ? {
              id: org.id,
              name: org.name,
              timezone: org.timezone,
              billingCurrency: org.billingCurrency,
              role,
            }
          : null,
        capabilities: {
          canEditOrganizationSettings: role === 'owner' || role === 'admin',
          canEditPlatformSettings: false,
        },
        delivery: {
          inApp: true,
          emailConfigured: false,
          notice: 'Email preferences are stored, but external email delivery is not configured.',
        },
      });
    },
  );

  router.put(
    '/companies/preferences',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.userId === 'string' && body.userId !== req.auth!.uid) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_preference_owner', message: 'You can only update your own preferences.' } });
        return;
      }
      if (typeof req.query.userId === 'string' && req.query.userId && req.query.userId !== req.auth!.uid) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_preference_owner', message: 'You can only update your own preferences.' } });
        return;
      }
      const parsed = companyPreferencesUpdateSchema.safeParse(body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      if (parsed.data.timezone !== undefined && !isValidTimezone(parsed.data.timezone)) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Timezone must be a valid IANA timezone name.' } });
        return;
      }
      const current = getCompanyUserPreferences(store, req.auth!.uid);
      const next: CompanyUserPreferences = {
        ...current,
        ...(parsed.data.inAppNotifications !== undefined
          ? { inAppNotifications: parsed.data.inAppNotifications }
          : {}),
        ...(parsed.data.emailNotifications !== undefined
          ? { emailNotifications: parsed.data.emailNotifications }
          : {}),
        notificationCategories: {
          ...current.notificationCategories,
          ...(parsed.data.notificationCategories || {}),
        },
        ...(parsed.data.timezone !== undefined ? { timezone: parsed.data.timezone } : {}),
        ...(parsed.data.dateFormat !== undefined ? { dateFormat: parsed.data.dateFormat } : {}),
        updatedAt: new Date().toISOString(),
      };
      store.companyUserPreferencesByUid.set(req.auth!.uid, next);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_preferences_updated',
        targetType: 'company_user_preferences',
        targetId: req.auth!.uid,
        summary: 'Updated personal company workspace preferences',
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, preferences: next });
    },
  );

  // =========================================================================
  // 4. ADMINISTRATION & OPERATIONS CONSOLE (/api/v1/admin/*)
  // =========================================================================

  router.use('/admin', requireAuth, requireRole('admin'));

  router.get('/admin/overview', (req: AuthenticatedRequest, res) => {
    const portfolios = Array.from(store.portfoliosByUid.values());
    const organizations = Array.from(store.organizationsById.values());
    const projects = Array.from(store.projectsById.values());
    const qaReviews = Array.from(store.qaReviewsById.values());

    res.json({
      ok: true,
      requestId: req.requestId,
      metrics: {
        totalContributors: portfolios.length,
        totalCompanies: organizations.length,
        pendingVerifications: store.verificationQueue.filter(
          (v) => v.status === 'pending_review',
        ).length,
        activeAndReviewProjects: projects.length,
        publishedOpportunities: store.publishedOpportunities.filter(
          (o) => o.publicationStatus === 'published',
        ).length,
        draftOpportunities: store.publishedOpportunities.filter(
          (o) => o.publicationStatus === 'draft',
        ).length,
        pendingQaReviews: qaReviews.filter((r) => r.status === 'pending_review').length,
        openDisputes: store.disputes.filter((d) => d.status === 'open').length,
      },
    });
  });

  router.get('/admin/contributors', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      contributors: Array.from(store.portfoliosByUid.values()),
    });
  });

  router.get('/admin/companies', (req: AuthenticatedRequest, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    let companies = Array.from(store.organizationsById.values());
    if (status) companies = companies.filter((c) => (c.organizationStatus || c.status || 'active') === status);
    if (q) companies = companies.filter((c) => (c.name + ' ' + c.id).toLowerCase().includes(q));
    res.json({
      ok: true,
      requestId: req.requestId,
      companies,
      organizations: companies,
    });
  });

  router.get('/admin/companies/:orgId', (req: AuthenticatedRequest, res) => {
    const org = store.organizationsById.get(req.params.orgId);
    if (!org) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Organization not found.' } });
      return;
    }
    const members = store.membersByOrgId.get(req.params.orgId) || [];
    res.json({ ok: true, requestId: req.requestId, company: org, organization: org, members });
  });

  router.get('/admin/companies/:orgId/status-events', (req: AuthenticatedRequest, res) => {
    const events = store.organizationStatusEvents?.get(req.params.orgId) || [];
    res.json({ ok: true, requestId: req.requestId, events });
  });

  router.get('/admin/companies/:orgId/members', (req: AuthenticatedRequest, res) => {
    const members = store.membersByOrgId.get(req.params.orgId) || [];
    res.json({ ok: true, requestId: req.requestId, members });
  });

  router.post('/admin/companies/:orgId/suspend', (req: AuthenticatedRequest, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 3) {
      res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'reason_required', message: 'A suspension reason is required.' } });
      return;
    }
    const org = store.organizationsById.get(req.params.orgId);
    if (!org) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Organization not found.' } });
      return;
    }
    if ((org.organizationStatus || org.status || 'active') === 'suspended') {
      res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'already_suspended', message: 'Organization is already suspended.' } });
      return;
    }
    org.organizationStatus = 'suspended';
    org.status = 'suspended';
    org.updatedAt = new Date().toISOString();
    store.organizationsById.set(org.id, org);
    const events = store.organizationStatusEvents?.get(org.id) || [];
    events.unshift({ id: crypto.randomUUID(), organizationId: org.id, actorId: req.auth!.uid, previousStatus: 'active', newStatus: 'suspended', reason, createdAt: new Date().toISOString() });
    if (!store.organizationStatusEvents) store.organizationStatusEvents = new Map();
    store.organizationStatusEvents.set(org.id, events);
    recordAuditEvent(store, { actorUid: req.auth!.uid, actorEmail: req.auth!.email, actorRole: 'admin', action: 'organization_suspended', targetType: 'organization', targetId: org.id, summary: `Suspended organization ${org.name}: ${reason}`, requestId: req.requestId });
    res.json({ ok: true, requestId: req.requestId, company: org, organization: org });
  });

  router.post('/admin/companies/:orgId/reactivate', (req: AuthenticatedRequest, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 3) {
      res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'reason_required', message: 'A reactivation reason is required.' } });
      return;
    }
    const org = store.organizationsById.get(req.params.orgId);
    if (!org) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Organization not found.' } });
      return;
    }
    if ((org.organizationStatus || org.status || 'active') !== 'suspended') {
      res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'not_suspended', message: 'Organization is not suspended.' } });
      return;
    }
    org.organizationStatus = 'active';
    org.status = 'active';
    org.updatedAt = new Date().toISOString();
    store.organizationsById.set(org.id, org);
    const events = store.organizationStatusEvents?.get(org.id) || [];
    events.unshift({ id: crypto.randomUUID(), organizationId: org.id, actorId: req.auth!.uid, previousStatus: 'suspended', newStatus: 'active', reason, createdAt: new Date().toISOString() });
    if (!store.organizationStatusEvents) store.organizationStatusEvents = new Map();
    store.organizationStatusEvents.set(org.id, events);
    recordAuditEvent(store, { actorUid: req.auth!.uid, actorEmail: req.auth!.email, actorRole: 'admin', action: 'organization_reactivated', targetType: 'organization', targetId: org.id, summary: `Reactivated organization ${org.name}: ${reason}`, requestId: req.requestId });
    res.json({ ok: true, requestId: req.requestId, company: org, organization: org });
  });

  router.patch('/admin/companies/:orgId/status', (req: AuthenticatedRequest, res) => {
    const status = req.body?.verificationStatus;
    if (
      status !== 'verified' &&
      status !== 'pending_review' &&
      status !== 'action_required'
    ) {
      res.status(400).json({ ok: false, error: { code: 'invalid_status', message: 'Invalid verification status.' } });
      return;
    }
    const org = store.organizationsById.get(req.params.orgId);
    if (!org) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Organization not found.' } });
      return;
    }
    org.verificationStatus = status;
    org.updatedAt = new Date().toISOString();

    recordAuditEvent(store, {
      actorUid: req.auth!.uid,
      actorEmail: req.auth!.email,
      actorRole: 'admin',
      action: 'admin_company_status_updated',
      targetType: 'organization',
      targetId: org.id,
      summary: `Set organization "${org.name}" verificationStatus to ${status}`,
      requestId: req.requestId,
    });

    res.json({ ok: true, requestId: req.requestId, company: org });
  });

  router.get('/admin/opportunities', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      opportunities: store.publishedOpportunities,
    });
  });

  router.post('/admin/opportunities/import-csv', (req: AuthenticatedRequest, res) => {
    const parsed = adminCsvImportSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(req, res, parsed.error.flatten());
      return;
    }

    const existingSlugs = new Set(store.publishedOpportunities.map((o) => o.slug));
    const { report, validOpportunities } = parseAndValidateOpportunitiesCsv(
      parsed.data.csvText,
      {
        existingSlugs,
        publishImmediately: parsed.data.publishImmediately,
      },
    );

    if (!parsed.data.dryRun && validOpportunities.length > 0) {
      store.publishedOpportunities.unshift(...validOpportunities);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'admin_opportunities_csv_import',
        targetType: 'opportunity_catalogue',
        targetId: 'batch_csv',
        summary: `Imported ${validOpportunities.length} opportunities (publish=${parsed.data.publishImmediately})`,
        requestId: req.requestId,
      });
    }

    res.json({ ok: true, requestId: req.requestId, dryRun: parsed.data.dryRun, report });
  });

  router.get('/admin/assessments', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      assessments: store.assessments,
      questionBank: store.questionBank,
    });
  });

  router.post('/admin/question-bank', (req: AuthenticatedRequest, res) => {
    const parsed = adminQuestionCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(req, res, parsed.error.flatten());
      return;
    }
    const item = {
      id: `qb-${crypto.randomBytes(4).toString('hex')}`,
      ...parsed.data,
      status: 'approved' as const,
      updatedAt: new Date().toISOString(),
    };
    store.questionBank.unshift(item);
    res.status(201).json({ ok: true, requestId: req.requestId, question: item });
  });

  router.post('/admin/assessments', (req: AuthenticatedRequest, res) => {
    const parsed = adminAssessmentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(req, res, parsed.error.flatten());
      return;
    }
    const item = {
      id: `adm-assm-${crypto.randomBytes(4).toString('hex')}`,
      ...parsed.data,
      status: 'draft' as const,
      updatedAt: new Date().toISOString(),
    };
    store.assessments.unshift(item);
    res.status(201).json({ ok: true, requestId: req.requestId, assessment: item });
  });

  router.get('/admin/assessment-attempts', (req: AuthenticatedRequest, res) => {
    const status = String(req.query.status || '').trim();
    const attempts = store.assessmentAttempts.filter((a) => !status || a.status === status);
    const resultsByAttempt = new Map(store.assessmentResults.map((r) => [r.attemptId, r]));
    res.json({
      ok: true,
      requestId: req.requestId,
      attempts: attempts.map((a) => ({
        ...a,
        assessmentTitle:
          store.assessments.find((asm) => asm.id === a.assessmentId)?.title || a.assessmentId,
        result: resultsByAttempt.get(a.attemptId) || null,
      })),
    });
  });

  router.get('/admin/assessment-attempts/:attemptId', (req: AuthenticatedRequest, res) => {
    const attempt = store.assessmentAttempts.find((a) => a.attemptId === req.params.attemptId);
    if (!attempt) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Attempt not found.' } });
      return;
    }
    const assessment = store.assessments.find((a) => a.id === attempt.assessmentId) || null;
    const questions = assessment
      ? store.questionBank.filter((q) => assessment.questionIds.includes(q.id))
      : [];
    const result = store.assessmentResults.find((r) => r.attemptId === attempt.attemptId) || null;
    res.json({
      ok: true,
      requestId: req.requestId,
      attempt,
      assessment,
      questions,
      result,
    });
  });

  router.patch('/admin/assessment-attempts/:attemptId/grade', (req: AuthenticatedRequest, res) => {
    const parsed = z
      .object({
        status: z.enum(['passed', 'not_passed', 'under_evaluation']),
        score: z.number().min(0).max(100).nullable().optional(),
        feedback: z.string().max(4000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(req, res, parsed.error.flatten());
      return;
    }
    const attempt = store.assessmentAttempts.find((a) => a.attemptId === req.params.attemptId);
    if (!attempt) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Attempt not found.' } });
      return;
    }
    const now = new Date().toISOString();
    attempt.status = parsed.data.status;
    let result = store.assessmentResults.find((r) => r.attemptId === attempt.attemptId);
    if (!result) {
      const assessment = store.assessments.find((a) => a.id === attempt.assessmentId);
      result = {
        attemptId: attempt.attemptId,
        assessmentId: attempt.assessmentId,
        assessmentTitle: assessment?.title || attempt.assessmentId,
        submissionReference: `ADM-${attempt.attemptId.slice(-6).toUpperCase()}`,
        status: parsed.data.status,
        scoreReleased: parsed.data.status !== 'under_evaluation',
        officialOutcomeLabel:
          parsed.data.status === 'passed'
            ? 'Passed'
            : parsed.data.status === 'not_passed'
              ? 'Not passed'
              : 'Awaiting evaluation',
        feedback: parsed.data.feedback || null,
        retakeEligible: parsed.data.status === 'not_passed',
        nextRecommendedAction:
          parsed.data.status === 'passed'
            ? 'View eligible opportunities.'
            : parsed.data.status === 'not_passed'
              ? 'Review feedback before retaking.'
              : 'Wait for reviewer feedback.',
        evaluatedAt: now,
      };
      store.assessmentResults.unshift(result);
    } else {
      result.status = parsed.data.status;
      result.scoreReleased = parsed.data.status !== 'under_evaluation';
      result.officialOutcomeLabel =
        parsed.data.status === 'passed'
          ? 'Passed'
          : parsed.data.status === 'not_passed'
            ? 'Not passed'
            : 'Awaiting evaluation';
      if (parsed.data.feedback !== undefined) result.feedback = parsed.data.feedback || null;
      result.retakeEligible = parsed.data.status === 'not_passed';
      result.evaluatedAt = now;
      if (parsed.data.score !== undefined && parsed.data.score !== null) {
        result.feedback = `${result.feedback || ''}\nServer score: ${parsed.data.score}%`.trim();
      }
    }
    recordAuditEvent(store, {
      actorUid: req.auth!.uid,
      actorEmail: req.auth!.email,
      actorRole: 'admin',
      action: 'admin_assessment_graded',
      targetType: 'assessment_attempt',
      targetId: attempt.attemptId,
      summary: `Graded assessment attempt ${attempt.attemptId} as ${parsed.data.status}`,
      requestId: req.requestId,
    });
    res.json({ ok: true, requestId: req.requestId, attempt, result });
  });

  router.get('/admin/projects', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      projects: Array.from(store.projectsById.values()),
    });
  });

  router.patch('/admin/projects/:projectId/status', (req: AuthenticatedRequest, res) => {
    const status = req.body?.status;
    const valid = ['under_review', 'active', 'paused', 'completed', 'archived'];
    if (!valid.includes(status)) {
      res.status(400).json({ ok: false, error: { code: 'invalid_status', message: 'Invalid project status.' } });
      return;
    }
    const proj = store.projectsById.get(req.params.projectId);
    if (!proj) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Project not found.' } });
      return;
    }
    proj.status = status;
    proj.updatedAt = new Date().toISOString();
    recordAuditEvent(store, {
      actorUid: req.auth!.uid,
      actorEmail: req.auth!.email,
      actorRole: 'admin',
      action: 'admin_project_status_updated',
      targetType: 'project',
      targetId: proj.id,
      summary: `Set project "${proj.title}" status to ${status}`,
      requestId: req.requestId,
    });
    res.json({ ok: true, requestId: req.requestId, project: proj });
  });

  router.get('/admin/verifications', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      verifications: store.verificationQueue,
    });
  });

  router.post('/admin/verifications/:id/decision', (req: AuthenticatedRequest, res) => {
    const parsed = adminVerificationDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(req, res, parsed.error.flatten());
      return;
    }
    const item = store.verificationQueue.find((v) => v.id === req.params.id);
    if (!item) {
      res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Verification record missing.' } });
      return;
    }
    item.status = parsed.data.status;
    item.reviewerNotes = parsed.data.reviewerNotes;

    if (item.subjectType === 'company_organization') {
      const org = store.organizationsById.get(item.subjectId);
      if (org) {
        org.verificationStatus =
          parsed.data.status === 'verified'
            ? 'verified'
            : parsed.data.status === 'rejected'
              ? 'action_required'
              : 'action_required';
      }
    }

    recordAuditEvent(store, {
      actorUid: req.auth!.uid,
      actorEmail: req.auth!.email,
      actorRole: 'admin',
      action: 'admin_verification_decision',
      targetType: item.subjectType,
      targetId: item.subjectId,
      summary: `Verification review for ${item.subjectName} marked ${parsed.data.status}`,
      requestId: req.requestId,
    });
    res.json({ ok: true, requestId: req.requestId, verification: item });
  });

  // In-memory preview company support centre.
  router.get(
    '/companies/support',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const tickets = store.supportTicketsByOrgId.get(orgId) || [];
      res.json({ ok: true, requestId: req.requestId, tickets });
    },
  );

  router.post(
    '/companies/support',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const body = (req.body || {}) as Record<string, unknown>;
      const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const category = typeof body.category === 'string' ? body.category : 'general';
      const allowedCategories = ['assessment', 'account', 'project', 'task', 'compensation', 'verification', 'general'];
      const attachmentNames = Array.isArray(body.attachmentNames) ? body.attachmentNames.map((x) => String(x)) : [];
      if (subject.length < 3 || subject.length > 160) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Subject must be between 3 and 160 characters.' } });
        return;
      }
      if (description.length < 10 || description.length > 4000) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Description must be between 10 and 4000 characters.' } });
        return;
      }
      if (!allowedCategories.includes(category)) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Invalid support category.' } });
        return;
      }
      const ticket = {
        id: `support-${crypto.randomBytes(4).toString('hex')}`,
        referenceNumber: `SUP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        subject,
        category: category as SupportTicket['category'],
        description,
        status: 'submitted' as SupportTicket['status'],
        attachmentNames,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        responses: [],
      };
      const list = store.supportTicketsByOrgId.get(orgId) || [];
      store.supportTicketsByOrgId.set(orgId, [ticket, ...list]);
      recordAuditEvent(store, {
        actorUid: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'company_support_created',
        targetType: 'support_ticket',
        targetId: ticket.id,
        summary: `Created company support ticket ${ticket.referenceNumber}`,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, ticket });
    },
  );

  router.post(
    '/companies/support/:ticketId/replies',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      const body = typeof (req.body as Record<string, unknown>)?.body === 'string' ? String((req.body as Record<string, unknown>).body).trim() : '';
      if (body.length < 1 || body.length > 4000) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Reply body must be between 1 and 4000 characters.' } });
        return;
      }
      const list = store.supportTicketsByOrgId.get(orgId) || [];
      const ticket = list.find((t) => t.id === req.params.ticketId);
      if (!ticket) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Company support ticket not found.' } });
        return;
      }
      if (ticket.status === 'resolved') {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Resolved tickets cannot receive new replies.' } });
        return;
      }
      const responses = Array.isArray(ticket.responses) ? [...ticket.responses] : [];
      responses.push({ id: crypto.randomUUID(), author: `${req.auth!.displayName} (Company)`, body, createdAt: new Date().toISOString(), authorRole: 'company' });
      ticket.responses = responses;
      ticket.status = 'in_review';
      ticket.updatedAt = new Date().toISOString();
      store.supportTicketsByOrgId.set(orgId, list);
      res.status(201).json({ ok: true, requestId: req.requestId, ticket });
    },
  );

  // In-memory preview admin support centre.
  router.get(
    '/admin/support-tickets',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const tickets: Array<Record<string, unknown>> = [];
      for (const [orgId, list] of store.supportTicketsByOrgId.entries()) {
        for (const ticket of list) {
          tickets.push({ ...ticket, contributorUid: 'dev-preview-company', contributorName: 'Claire Bennett (Preview)', organizationId: orgId });
        }
      }
      tickets.sort((a, b) => (String(a.createdAt) < String(b.createdAt) ? 1 : -1));
      res.json({ ok: true, requestId: req.requestId, tickets });
    },
  );

  router.post(
    '/admin/support-tickets/:ticketId/replies',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const body = typeof (req.body as Record<string, unknown>)?.body === 'string' ? String((req.body as Record<string, unknown>).body).trim() : '';
      if (body.length < 1 || body.length > 4000) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Reply body must be between 1 and 4000 characters.' } });
        return;
      }
      let foundOrgId: string | null = null;
      let ticket: any = null;
      for (const [orgId, list] of store.supportTicketsByOrgId.entries()) {
        const candidate = list.find((t) => t.id === req.params.ticketId);
        if (candidate) { foundOrgId = orgId; ticket = candidate; break; }
      }
      if (!ticket || !foundOrgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Support ticket not found.' } });
        return;
      }
      const responses = Array.isArray(ticket.responses) ? [...ticket.responses] : [];
      const responseId = crypto.randomUUID();
      responses.push({ id: responseId, author: `OppSift Support (${req.auth!.displayName})`, body, createdAt: new Date().toISOString() });
      ticket.responses = responses;
      ticket.status = ticket.status === 'resolved' ? 'resolved' : 'in_review';
      ticket.updatedAt = new Date().toISOString();
      const list = store.supportTicketsByOrgId.get(foundOrgId) || [];
      store.supportTicketsByOrgId.set(foundOrgId, list);
      pushCompanyNotification(store, ticket.organizationId || foundOrgId, {
        category: 'system',
        title: 'Support reply received',
        body: `OppSift Support replied to ticket ${ticket.referenceNumber}: ${body.slice(0, 160)}`,
        href: '/company/support',
        eventKey: `support-reply:${ticket.id}:${responseId}`,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, ticket });
    },
  );

  router.patch(
    '/admin/support-tickets/:id/status',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const nextStatus = (req.body as Record<string, unknown>)?.status;
      if (nextStatus !== 'in_review' && nextStatus !== 'resolved') {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Support status can only move to in_review or resolved.' } });
        return;
      }
      let foundOrgId: string | null = null;
      let ticket: any = null;
      for (const [orgId, list] of store.supportTicketsByOrgId.entries()) {
        const candidate = list.find((t) => t.id === req.params.id);
        if (candidate) { foundOrgId = orgId; ticket = candidate; break; }
      }
      if (!ticket || !foundOrgId) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Support ticket not found.' } });
        return;
      }
      const current = String(ticket.status);
      const allowed: Record<string, string[]> = { draft_local_preview: ['in_review'], submitted: ['in_review', 'resolved'], in_review: ['resolved'], resolved: [] };
      if (!allowed[current]?.includes(String(nextStatus))) {
        res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: `Invalid support ticket transition ${current} -> ${nextStatus}.` } });
        return;
      }
      ticket.status = String(nextStatus) as SupportTicket['status'];
      ticket.updatedAt = new Date().toISOString();
      const list = store.supportTicketsByOrgId.get(foundOrgId) || [];
      store.supportTicketsByOrgId.set(foundOrgId, list);
      res.json({ ok: true, requestId: req.requestId, ticket });
    },
  );

  router.get('/admin/disputes', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      disputes: store.disputes,
    });
  });

  // Preview-mode platform role inventory and controlled grant/revoke.
  // Operates on the in-memory account store; changes take effect on the next
  // preview login because preview tokens carry the role at issue time.
  const previewAdminBaseRoles = new Map<string, string>();

  router.get('/admin/roles', (req: AuthenticatedRequest, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 50) || 50));
    let users = Array.from(store.accounts.values()).map((u) => ({
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      accountType: u.role === 'company' ? 'company' : u.role === 'admin' ? 'contributor' : u.role,
      roles: u.role === 'admin' ? ['admin'] : [],
      isAdmin: u.role === 'admin',
      adminGrantedBy: null,
      adminGrantedAt: null,
      createdAt: u.createdAt,
    }));
    if (q) {
      users = users.filter((u) => (u.email + ' ' + u.displayName).toLowerCase().includes(q));
    }
    const total = users.length;
    const start = (page - 1) * pageSize;
    const pageItems = users.slice(start, start + pageSize);
    res.json({
      ok: true,
      requestId: req.requestId,
      users: pageItems,
      total,
      page,
      pageSize,
      grantAuthorityAvailable: true,
    });
  });

  router.post('/admin/roles/:uid/grant', (req: AuthenticatedRequest, res) => {
    const targetUid = req.params.uid;
    const actorId = req.auth!.uid;
    if (targetUid === actorId) {
      recordAuditEvent(store, {
        actorUid: actorId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'admin_role_grant_rejected',
        targetType: 'user_role',
        targetId: targetUid,
        summary: 'Rejected self-promotion attempt.',
        requestId: req.requestId,
      });
      res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'separation_of_duties', message: 'You cannot grant an administrator role to yourself.' } });
      return;
    }
    const account = store.accounts.get(targetUid);
    if (!account) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'user_not_found', message: 'User not found.' } });
      return;
    }
    if (account.role === 'admin') {
      recordAuditEvent(store, {
        actorUid: actorId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'admin_role_grant_rejected',
        targetType: 'user_role',
        targetId: targetUid,
        summary: `Duplicate administrator grant attempt for ${account.email}.`,
        requestId: req.requestId,
      });
      res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'duplicate_grant', message: 'User already has an administrator role.' } });
      return;
    }
    previewAdminBaseRoles.set(targetUid, account.role);
    account.role = 'admin';
    store.accounts.set(targetUid, account);
    recordAuditEvent(store, {
      actorUid: actorId,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      action: 'admin_role_granted',
      targetType: 'user_role',
      targetId: targetUid,
      summary: `Granted administrator role to ${account.email}`,
      requestId: req.requestId,
    });
    res.status(201).json({ ok: true, requestId: req.requestId, user: { uid: targetUid, email: account.email, displayName: account.displayName, roles: ['admin'], isAdmin: true } });
  });

  router.delete('/admin/roles/:uid', (req: AuthenticatedRequest, res) => {
    const targetUid = req.params.uid;
    const actorId = req.auth!.uid;
    if (targetUid === actorId) {
      recordAuditEvent(store, {
        actorUid: actorId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'admin_role_revocation_rejected',
        targetType: 'user_role',
        targetId: targetUid,
        summary: 'Rejected self-revocation attempt.',
        requestId: req.requestId,
      });
      res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'separation_of_duties', message: 'You cannot revoke your own administrator role.' } });
      return;
    }
    const account = store.accounts.get(targetUid);
    if (!account) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'user_not_found', message: 'User not found.' } });
      return;
    }
    if (account.role !== 'admin') {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'role_not_found', message: 'User does not have an administrator role.' } });
      return;
    }
    // Last-administrator protection.
    const adminCount = Array.from(store.accounts.values()).filter((u) => u.role === 'admin').length;
    if (adminCount <= 1) {
      recordAuditEvent(store, {
        actorUid: actorId,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'admin_role_revocation_rejected',
        targetType: 'user_role',
        targetId: targetUid,
        summary: 'Rejected revocation: last administrator protected.',
        requestId: req.requestId,
      });
      res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'last_administrator_protected', message: 'Cannot revoke the last active administrator.' } });
      return;
    }
    const baseRole = previewAdminBaseRoles.get(targetUid) || 'contributor';
    account.role = baseRole as 'contributor' | 'company' | 'admin';
    store.accounts.set(targetUid, account);
    previewAdminBaseRoles.delete(targetUid);
    recordAuditEvent(store, {
      actorUid: actorId,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      action: 'admin_role_revoked',
      targetType: 'user_role',
      targetId: targetUid,
      summary: `Revoked administrator role from ${account.email}`,
      requestId: req.requestId,
    });
    res.json({ ok: true, requestId: req.requestId, user: { uid: targetUid, email: account.email, displayName: account.displayName, roles: [], isAdmin: false } });
  });

  // Preview-mode account lifecycle management.
  router.get('/admin/accounts', (req: AuthenticatedRequest, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const accountType = typeof req.query.accountType === 'string' ? req.query.accountType : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    let items = Array.from(store.accounts.values()).map((u) => ({
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      accountType: u.role === 'company' ? 'company' : u.role === 'admin' ? 'contributor' : u.role,
      accountStatus: u.accountStatus || 'active',
      role: u.role,
      createdAt: u.createdAt,
    }));
    if (q) items = items.filter((u) => (u.email + ' ' + u.displayName + ' ' + u.uid).toLowerCase().includes(q));
    if (accountType) items = items.filter((u) => u.accountType === accountType);
    if (status) items = items.filter((u) => u.accountStatus === status);
    res.json({ ok: true, requestId: req.requestId, users: items });
  });

  router.get('/admin/accounts/:uid/status-events', (req: AuthenticatedRequest, res) => {
    res.json({ ok: true, requestId: req.requestId, events: [] });
  });

  router.post('/admin/accounts/:uid/suspend', (req: AuthenticatedRequest, res) => {
    const targetUid = req.params.uid;
    const actorId = req.auth!.uid;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 3) {
      res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'reason_required', message: 'A suspension reason is required.' } });
      return;
    }
    if (targetUid === actorId) {
      recordAuditEvent(store, { actorUid: actorId, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'account_suspension_rejected', targetType: 'account', targetId: targetUid, summary: 'Rejected self-suspension attempt.', requestId: req.requestId });
      res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'self_suspension_forbidden', message: 'You cannot suspend your own account.' } });
      return;
    }
    const account = store.accounts.get(targetUid);
    if (!account) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'user_not_found', message: 'User not found.' } });
      return;
    }
    // Protect platform owners (preview admin).
    if (targetUid === 'dev-preview-admin') {
      recordAuditEvent(store, { actorUid: actorId, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'account_suspension_rejected', targetType: 'account', targetId: targetUid, summary: 'Rejected suspension of protected platform owner.', requestId: req.requestId });
      res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'protected_account', message: 'Protected platform owners cannot be suspended.' } });
      return;
    }
    // Last admin protection.
    const adminCount = Array.from(store.accounts.values()).filter((u) => u.role === 'admin' && (u.accountStatus || 'active') === 'active').length;
    if (account.role === 'admin' && adminCount <= 1) {
      recordAuditEvent(store, { actorUid: actorId, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'account_suspension_rejected', targetType: 'account', targetId: targetUid, summary: 'Rejected suspension: last administrator protected.', requestId: req.requestId });
      res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'last_administrator_protected', message: 'Cannot suspend the last active administrator.' } });
      return;
    }
    if ((account.accountStatus || 'active') === 'suspended') {
      recordAuditEvent(store, { actorUid: actorId, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'account_suspension_rejected', targetType: 'account', targetId: targetUid, summary: 'Duplicate suspension attempt.', requestId: req.requestId });
      res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'already_suspended', message: 'Account is already suspended.' } });
      return;
    }
    account.accountStatus = 'suspended';
    store.accounts.set(targetUid, account);
    recordAuditEvent(store, { actorUid: actorId, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'account_suspended', targetType: 'account', targetId: targetUid, summary: `Suspended account ${account.email}: ${reason}`, requestId: req.requestId });
    res.json({ ok: true, requestId: req.requestId, user: { uid: targetUid, accountStatus: 'suspended', reason } });
  });

  router.post('/admin/accounts/:uid/reactivate', (req: AuthenticatedRequest, res) => {
    const targetUid = req.params.uid;
    const actorId = req.auth!.uid;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 3) {
      res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'reason_required', message: 'A reactivation reason is required.' } });
      return;
    }
    const account = store.accounts.get(targetUid);
    if (!account) {
      res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'user_not_found', message: 'User not found.' } });
      return;
    }
    if ((account.accountStatus || 'active') !== 'suspended') {
      recordAuditEvent(store, { actorUid: actorId, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'account_reactivation_rejected', targetType: 'account', targetId: targetUid, summary: 'Reactivation attempted on non-suspended account.', requestId: req.requestId });
      res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'not_suspended', message: 'Account is not suspended.' } });
      return;
    }
    account.accountStatus = 'active';
    store.accounts.set(targetUid, account);
    recordAuditEvent(store, { actorUid: actorId, actorEmail: req.auth!.email, actorRole: req.auth!.role, action: 'account_reactivated', targetType: 'account', targetId: targetUid, summary: `Reactivated account ${account.email}: ${reason}`, requestId: req.requestId });
    res.json({ ok: true, requestId: req.requestId, user: { uid: targetUid, accountStatus: 'active', reason } });
  });

  router.get('/admin/audit-logs', (req: AuthenticatedRequest, res) => {
    const qs = (key: string) => (typeof req.query[key] === 'string' ? (req.query[key] as string) : undefined);
    const page = filterAuditLogsInMemory(store.auditLogs, {
      q: qs('q'),
      action: qs('action'),
      actor: qs('actor'),
      target: qs('target'),
      targetType: qs('targetType'),
      organizationId: qs('organizationId'),
      from: qs('from'),
      to: qs('to'),
      page: qs('page') ? Number(qs('page')) : undefined,
      pageSize: qs('pageSize') ? Number(qs('pageSize')) : undefined,
    });
    res.json({ ok: true, requestId: req.requestId, ...page });
  });

  router.get('/admin/settings', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      settings: store.platformSettings,
    });
  });

  router.put('/admin/settings', (req: AuthenticatedRequest, res) => {
    const parsed = adminPlatformSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(req, res, parsed.error.flatten());
      return;
    }
    store.platformSettings = {
      ...store.platformSettings,
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    recordAuditEvent(store, {
      actorUid: req.auth!.uid,
      actorEmail: req.auth!.email,
      actorRole: 'admin',
      action: 'admin_settings_updated',
      targetType: 'platform_settings',
      targetId: 'global',
      summary: 'Updated OppSift global governance settings',
      requestId: req.requestId,
    });
    res.json({ ok: true, requestId: req.requestId, settings: store.platformSettings });
  });

  // Preview contributor assessment visibility (development preview only)
  router.get('/contributor/assessments', (req: AuthenticatedRequest, res) => {
    const assessments = store.assessments
      .filter((a) => a.status === 'published')
      .map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        description: '',
        requiredForOnboarding: false,
        estimatedMinutes: a.timeLimitMinutes,
        timeLimitMinutes: a.timeLimitMinutes,
        allowSaveAndResume: true,
        retakePolicySummary: 'Retakes are reviewed by OppSift quality operations.',
        skillsTested: [],
        formatSummary: 'Server-assessed qualification',
        instructions: [],
        preparationNotes: [],
        accessibilityNotes: '',
        eligible: true,
        questions: [],
      }));
    res.json({
      ok: true,
      requestId: req.requestId,
      assessments,
      attempts: store.assessmentAttempts,
      results: store.assessmentResults,
    });
  });

  router.get('/contributor/assessment-results', (req: AuthenticatedRequest, res) => {
    res.json({ ok: true, requestId: req.requestId, results: store.assessmentResults });
  });

  // Part 5 Commercial Validation, Managed Pilots, CRM, Financial & Investor Readiness
  router.use('/admin/part5', createPart5AdminCommercialRouter());

  return router;
}
