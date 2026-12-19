import crypto from 'node:crypto';
import express, { Response } from 'express';
import type {
  CompanyDataset,
  CompanyInvitationRecord,
  CompanyOrganization,
  CompanyProject,
  CompanyTaskBatch,
  ContributorPortfolio,
  PreviewSessionAccount,
} from '../../../src/types/platformExtended';
import type { Opportunity } from '../../../src/types/opportunity';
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
import { getPlatformStore, recordAuditEvent } from '../../repositories/devMemoryStore';
import { parseAndValidateOpportunitiesCsv } from '../../services/csvImporter';
import { buildMatchCandidateFromPortfolio } from '../../services/matchingService';
import {
  adminAssessmentCreateSchema,
  adminCsvImportSchema,
  adminPlatformSettingsSchema,
  adminQuestionCreateSchema,
  adminVerificationDecisionSchema,
  companyInvitationCreateSchema,
  companyOnboardingSchema,
  companyProjectCreateSchema,
  companyTeamInviteSchema,
  datasetCreateSchema,
  portfolioUpdateSchema,
  previewLoginSchema,
  previewRegisterSchema,
  qaReviewDecisionSchema,
} from '../../validators/schemas';
import { createPart5AdminCommercialRouter } from './commercialRouter';
import { createChunk5PersistentRouter } from './chunk5Router';
import { createPersistentSupabaseRouter } from './persistentRouter';

export function createApiV1Router(sharedOpportunitiesCatalog: Opportunity[]) {
  const router = express.Router();
  const store = getPlatformStore(sharedOpportunitiesCatalog);

  router.use(attachAuth);

  // Persistent Supabase-backed workflows for verified Supabase sessions.
  // Development preview sessions fall through to the existing preview routes.
  router.use(createChunk5PersistentRouter());
  router.use(createPersistentSupabaseRouter());

  const authRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 40,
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
    (req: AuthenticatedRequest, res) => {
      const parsed = companyTeamInviteSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(req, res, parsed.error.flatten());
        return;
      }
      const orgId = req.auth!.organizationId!;
      const invite = {
        id: `tinv-${crypto.randomBytes(4).toString('hex')}`,
        email: parsed.data.email,
        role: parsed.data.role,
        invitedBy: req.auth!.displayName,
        status: 'pending' as const,
        createdAt: new Date().toISOString(),
      };
      const existing = store.teamInvitesByOrgId.get(orgId) || [];
      store.teamInvitesByOrgId.set(orgId, [invite, ...existing]);
      res.status(201).json({ ok: true, requestId: req.requestId, invitation: invite });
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
      const nextStatus =
        body?.status === 'draft' ||
        body?.status === 'submitted' ||
        body?.status === 'paused'
          ? body.status
          : existing.status;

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

      const candidates = Array.from(store.portfoliosByUid.values())
        .filter((p) => p.visibility !== 'private')
        .map((p) =>
          buildMatchCandidateFromPortfolio(p, project, {
            shortlistedUids,
            invitedProjectIdsByUid: invitedMap,
          }),
        )
        .filter((c) => {
          if (!q) return true;
          const hay = [
            c.displayName,
            c.headline,
            c.country,
            ...c.skills,
            ...c.languages,
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        });

      res.json({
        ok: true,
        requestId: req.requestId,
        candidates,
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
      if (!target) {
        res.status(404).json({
          ok: false,
          requestId: req.requestId,
          error: { code: 'not_found', message: 'Contributor profile not found.' },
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
      res.status(201).json({ ok: true, requestId: req.requestId, invitation });
    },
  );

  // In-memory preview task authoring (development preview sessions only).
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
      res.status(201).json({ ok: true, requestId: req.requestId, assignment: { taskId: task.id, contributorId } });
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
      res.json({ ok: true, requestId: req.requestId, batches, qaReviews });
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
      const datasets = Array.from(store.datasetsById.values()).filter(
        (d) => d.organizationId === orgId,
      );
      res.json({ ok: true, requestId: req.requestId, datasets });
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
      if (project && project.organizationId !== orgId) {
        res.status(403).json({ ok: false, error: { code: 'forbidden_tenant', message: 'Invalid project association.' } });
        return;
      }

      const id = `ds-${crypto.randomBytes(4).toString('hex')}`;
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
        createdAt: new Date().toISOString(),
        isPreviewRecord: req.auth!.isPreviewAccount,
      };
      store.datasetsById.set(id, dataset);
      res.status(201).json({ ok: true, requestId: req.requestId, dataset });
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

  router.get(
    '/companies/notifications',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    (req: AuthenticatedRequest, res) => {
      const orgId = req.auth!.organizationId!;
      res.json({
        ok: true,
        requestId: req.requestId,
        notifications: store.notificationsByOrgId.get(orgId) || [],
      });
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
    res.json({
      ok: true,
      requestId: req.requestId,
      companies: Array.from(store.organizationsById.values()),
    });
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

  router.get('/admin/disputes', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      disputes: store.disputes,
    });
  });

  router.get('/admin/audit-logs', (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      requestId: req.requestId,
      logs: store.auditLogs,
    });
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

  // Part 5 Commercial Validation, Managed Pilots, CRM, Financial & Investor Readiness
  router.use('/admin/part5', createPart5AdminCommercialRouter());

  return router;
}
