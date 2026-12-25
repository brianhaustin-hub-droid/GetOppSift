import express, { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../../middleware/auth';
import { requireAuth, requireCompanyPermission, requireRole } from '../../middleware/auth';
import { getPublicAppUrl } from '../../env';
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
  qaReviewDecisionSchema,
} from '../../validators/schemas';
import { buildCompanyContributorProfile } from '../../services/companyTalentService';
import {
  createCase,
  getCase,
  getCaseById,
  getIdentitySlaEligibility,
  listSubmissionEvents,
  listEvidenceForCase,
  listAdminEvidenceForCase,
  listReviewerDecisions,
  getSignalsForCase,
  submitExtracted,
  recordStructuralValidation,
  requestDeletion,
  listCasesForReview,
  decideCase,
  encryptionAvailable,
  getCountryRegistry,
  listDeletionReceipts,
  cleanupExpiredEvidence,
  uploadEvidence,
} from '../../services/identityVerificationService';
import { sendEmail } from '../../services/email';
import { companyInvitationEmail, teamInvitationEmail } from '../../services/email/templates';
import { isEmailConfigured } from '../../config/email';
import { isStorageConfigured, uploadFile, listFilesForDataset, listFilesForTask, listFilesForSubmission, listPortfolioFiles, getFileRecord, createSignedDownloadUrl, deleteFile, replaceFile, STORAGE_BUCKETS } from '../../services/storage';
import { parseAndValidateOpportunitiesCsv } from '../../services/csvImporter';
import {
  acceptTask,
  addAdminSupportReply,
  addSupportReply,
  adminClient,
  applyToOpportunity,
  applyToProject,
  cancelCompanyInvitation,
  completeTraining,
  completeTrainingStep,
  createCompanyInvitation,
  createCompanyProject,
  createDataset,
  createSupportTicket,
  createTeamInvitation,
  decideQaReview,
  decideVerification,
  getAdminFinance,
  getCompanyAnalytics,
  getCompanyBilling,
  getCompanyContributorPortfolio,
  getCompanyUserPreferences,
  getCompanyWorkspace,
  getProjectById,
  getUserEmail,
  getDataset,
  getContributorProject,
  getContributorTask,
  getIdentityVerification,
  getLinkedInVerification,
  getOrCreateContributorProfile,
  getOrganizationBundle,
  getPlatformSettings,
  getPortfolio,
  getPreferences,
  getProjectQualification,
  getProjectTraining,
  getPublicPortfolio,
  initiateIdentityVerification,
  listAdminAssessments,
  listAllOrganizations,
  listAllSupportTickets,
  listAllPortfolios,
  listAllProjects,
  listAssessmentAttempts,
  listAssessmentResults,
  listAuditLogs,
  listCompanyInvitations,
  listContributorProjects,
  listContributorTasks,
  listDatasets,
  listDisputes,
  listEarnings,
  listNotifications,
  listNotificationsForAdmin,
  listOpportunities,
  listOpportunityApplications,
  listOrganizationMembers,
  listOrganizationNotifications,
  listOrganizationProjects,
  markOrganizationNotificationRead,
  queryDatasets,
  queryOrganizationNotifications,
  listPayouts,
  listProjectInvitations,
  listPublishedAssessments,
  listQuestionBank,
  listSavedOpportunityIds,
  listSubmissions,
  listSupportTickets,
  listTalentCandidates,
  listTimeSessions,
  listVerificationQueue,
  markNotificationRead,
  opportunityToRow,
  resendCompanyInvitation,
  respondProjectInvitation,
  provisionCompany,
  saveAssessmentDraft,
  saveTaskSubmission,
  startAssessmentAttempt,
  startTimeSession,
  submitAssessmentAttempt,
  submitLinkedInVerification,
  summarizeEarnings,
  toggleSavedOpportunity,
  toggleShortlist,
  updateCompanyProject,
  updateCompanyUserPreferences,
  updateContributorProfile,
  updateDataset,
  updateOrganization,
  updatePlatformSettings,
  updatePortfolio,
  updatePreferences,
  updateTimeSession,
  writeAudit,
} from '../../repositories/supabasePlatformRepository';
import {
  getAdminOrganization,
  getAdminOrganizationMembers,
  getOrganizationStatusEvents,
  listAdminOrganizations,
  reactivateOrganization,
  removeOrganizationMember,
  suspendOrganization,
  transferOrganizationOwnership,
} from '../../repositories/supabaseCompanyAdminRepository';

const identitySessionSchema = z.object({
  countryCode: z.string().trim().min(2).max(80),
  documentType: z.enum(['passport', 'national_id', 'drivers_license']),
});

const linkedInSchema = z.object({
  profileUrl: z.string().trim().url().max(300),
  ownershipConfirmed: z.literal(true),
  reviewConsentAccepted: z.literal(true),
});

const answersSchema = z.object({
  answers: z.record(z.string(), z.unknown()).default({}),
});

const coverNoteSchema = z.object({
  coverNote: z.string().trim().max(2000).default(''),
});

const supportTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  category: z.enum(['assessment', 'account', 'project', 'task', 'compensation', 'verification', 'general']),
  description: z.string().trim().min(10).max(4000),
  attachmentNames: z.array(z.string().trim().max(160)).max(10).default([]),
});

const replySchema = z.object({ body: z.string().trim().min(1).max(4000) });

const provisionSchema = z.object({
  organizationName: z.string().trim().min(2).max(160),
  country: z.string().trim().max(80).default(''),
});

const timeActionSchema = z.object({
  action: z.enum(['pause', 'resume', 'end', 'submit']),
});

const startTimeSchema = z.object({
  projectId: z.string().uuid(),
  taskId: z.string().uuid().nullable().optional(),
});

const preferencesSchema = z.object({
  preferredLanguage: z.string().trim().max(60).optional(),
  timezone: z.string().trim().max(80).optional(),
  countryCode: z.string().trim().max(80).optional(),
  notifications: z.record(z.string(), z.boolean()).optional(),
  privacy: z.record(z.string(), z.unknown()).optional(),
});

function sendError(req: AuthenticatedRequest, res: Response, error: unknown) {
  const e = error as Error & { status?: number; code?: string };
  const status = e.status || 500;
  const code = e.code || (status === 403 ? 'forbidden' : status === 404 ? 'not_found' : status === 409 ? 'conflict' : 'persistence_error');
  const message =
    status >= 500
      ? 'The persistent backend could not complete this request.'
      : e.message || 'Request could not be completed.';
  res.status(status).json({ ok: false, requestId: req.requestId, error: { code, message } });
}

function validation(req: AuthenticatedRequest, res: Response, details: unknown) {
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

/**
 * Persistent Supabase-backed routes. Mounted before the legacy in-memory
 * routes. It handles only verified Supabase sessions; preview sessions fall
 * through to the existing development preview routes unchanged.
 */
export function createPersistentSupabaseRouter() {
  const router = express.Router();

  router.use((req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (req.path.startsWith('/portfolios/public/') || req.auth?.authSource === 'supabase' || req.authFailure) {
      next();
      return;
    }
    next('router');
  });

  router.use(async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') { next(); return; }
    if (req.auth?.role === 'admin') { next(); return; }
    const orgId = req.auth?.organizationId;
    if (!orgId) { next(); return; }
    try {
      const org = await getAdminOrganization(orgId);
      if ((org.organizationStatus || org.status) === 'suspended') {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'organization_suspended', message: 'This organization is suspended and cannot perform this action.' } });
        return;
      }
    } catch {
      // fall through
    }
    next();
  });

  // Public persistent portfolio lookup (no auth required).
  router.get('/portfolios/public/:slug', async (req, res, next) => {
    try {
      const slug = String(req.params.slug || '').trim().toLowerCase();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        res.status(400).json({ ok: false, error: { code: 'invalid_slug', message: 'Invalid portfolio slug.' } });
        return;
      }
      const portfolio = await getPublicPortfolio(slug);
      if (!portfolio) {
        // Allow development preview portfolios (in-memory) to fall through.
        next();
        return;
      }
      res.json({ ok: true, portfolio });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Contributor workspace
  // -------------------------------------------------------------------------

  router.get('/contributor/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const profile = await getOrCreateContributorProfile({
        uid: req.auth!.uid,
        displayName: req.auth!.displayName,
        email: req.auth!.email,
        countryCode: req.auth!.countryCode,
      });
      res.json({ ok: true, requestId: req.requestId, profile });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.put('/contributor/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const profile = await updateContributorProfile(req.auth!.uid, body);
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'contributor_profile_updated',
        targetType: 'contributor_profile',
        targetId: req.auth!.uid,
        summary: 'Updated contributor profile',
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, profile });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  const getMyPortfolio = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const portfolio = await getPortfolio(req.auth!.uid, {
        displayName: req.auth!.displayName,
        email: req.auth!.email,
        countryCode: req.auth!.countryCode,
      });
      res.json({ ok: true, requestId: req.requestId, portfolio });
    } catch (error) {
      sendError(req, res, error);
    }
  };

  const updateMyPortfolio = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const portfolio = await updatePortfolio(req.auth!.uid, req.body as Record<string, unknown>);
      res.json({ ok: true, requestId: req.requestId, portfolio });
    } catch (error) {
      sendError(req, res, error);
    }
  };

  // The contributor portfolio screens use /portfolios/me. Persist both aliases
  // for Supabase sessions instead of falling through to the preview memory store.
  router.get('/portfolios/me', requireAuth, getMyPortfolio);
  router.put('/portfolios/me', requireAuth, updateMyPortfolio);
  router.get('/contributor/portfolio', requireAuth, getMyPortfolio);
  router.put('/contributor/portfolio', requireAuth, updateMyPortfolio);

  router.get('/contributor/verification/identity', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, verification: await getIdentityVerification(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/verification/identity/session', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = identitySessionSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const verification = await initiateIdentityVerification(req.auth!.uid, parsed.data.countryCode, parsed.data.documentType);
      res.status(201).json({ ok: true, requestId: req.requestId, verification });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/verification/linkedin', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, verification: await getLinkedInVerification(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/verification/linkedin', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = linkedInSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const verification = await submitLinkedInVerification(req.auth!.uid, parsed.data);
      res.status(201).json({ ok: true, requestId: req.requestId, verification });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/assessments', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const [assessments, attempts, results] = await Promise.all([
        listPublishedAssessments(),
        listAssessmentAttempts(req.auth!.uid),
        listAssessmentResults(req.auth!.uid),
      ]);
      res.json({ ok: true, requestId: req.requestId, assessments, attempts, results });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/assessments/:assessmentId/questions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const assessments = await listPublishedAssessments();
      const assessment = assessments.find((a) => a.id === req.params.assessmentId);
      if (!assessment) {
        res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Assessment not found.' } });
        return;
      }
      res.json({ ok: true, requestId: req.requestId, assessment });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/assessments/:assessmentId/attempts', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const attempt = await startAssessmentAttempt(req.auth!.uid, req.params.assessmentId);
      res.status(201).json({ ok: true, requestId: req.requestId, attempt });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/contributor/assessment-attempts/:attemptId', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = answersSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const attempt = await saveAssessmentDraft(req.auth!.uid, req.params.attemptId, parsed.data.answers);
      res.json({ ok: true, requestId: req.requestId, attempt });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/assessment-attempts/:attemptId/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = answersSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const result = await submitAssessmentAttempt(req.auth!.uid, req.params.attemptId, parsed.data.answers);
      res.json({ ok: true, requestId: req.requestId, result });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/assessment-results', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, results: await listAssessmentResults(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/opportunities/saved', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, savedIds: await listSavedOpportunityIds(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/opportunities/:opportunityId/saved', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const savedIds = await toggleSavedOpportunity(req.auth!.uid, req.params.opportunityId);
      res.json({ ok: true, requestId: req.requestId, savedIds });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/opportunities/:opportunityId/applications', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = coverNoteSchema.safeParse(req.body || {});
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const application = await applyToOpportunity(req.auth!.uid, req.params.opportunityId, parsed.data.coverNote);
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'opportunity_application_submitted',
        targetType: 'opportunity',
        targetId: req.params.opportunityId,
        summary: 'Submitted an opportunity application',
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, application });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/opportunity-applications', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, applications: await listOpportunityApplications(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/invitations', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, invitations: await listProjectInvitations(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/invitations/:invitationId/respond', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = projectInvitationRespondSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const invitation = await respondProjectInvitation(req.auth!.uid, req.params.invitationId, parsed.data.action);
      res.json({ ok: true, requestId: req.requestId, invitation });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/projects', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, projects: await listContributorProjects(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/projects/:projectId', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, project: await getContributorProject(req.auth!.uid, req.params.projectId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/projects/:projectId/invitations', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const invitations = (await listProjectInvitations(req.auth!.uid)).filter((i) => i.projectId === req.params.projectId);
      res.json({ ok: true, requestId: req.requestId, invitations });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/projects/:projectId/qualification', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, qualification: await getProjectQualification(req.auth!.uid, req.params.projectId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/projects/:projectId/training', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, training: await getProjectTraining(req.auth!.uid, req.params.projectId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/projects/:projectId/training/steps/:stepId', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const training = await completeTrainingStep(req.auth!.uid, req.params.projectId, req.params.stepId);
      res.json({ ok: true, requestId: req.requestId, training });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/projects/:projectId/training/complete', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const training = await completeTraining(req.auth!.uid, req.params.projectId);
      res.json({ ok: true, requestId: req.requestId, training });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/projects/:projectId/apply', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const project = await applyToProject(req.auth!.uid, req.params.projectId);
      res.status(201).json({ ok: true, requestId: req.requestId, project });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/tasks', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, tasks: await listContributorTasks(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/tasks/:taskId', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, task: await getContributorTask(req.auth!.uid, req.params.taskId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/tasks/:taskId/accept', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const assignment = await acceptTask(req.auth!.uid, req.params.taskId);
      res.json({ ok: true, requestId: req.requestId, assignment });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/submissions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, submissions: await listSubmissions(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.put('/contributor/tasks/:taskId/draft', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const submission = await saveTaskSubmission(req.auth!.uid, req.params.taskId, (req.body?.responsePayload || req.body || {}) as Record<string, unknown>, false);
      res.json({ ok: true, requestId: req.requestId, submission });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/tasks/:taskId/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const submission = await saveTaskSubmission(req.auth!.uid, req.params.taskId, (req.body?.responsePayload || req.body || {}) as Record<string, unknown>, true);
      res.status(201).json({ ok: true, requestId: req.requestId, submission });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/time-sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, sessions: await listTimeSessions(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/time-sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = startTimeSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const session = await startTimeSession(req.auth!.uid, parsed.data.projectId, parsed.data.taskId || null);
      res.status(201).json({ ok: true, requestId: req.requestId, session });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/contributor/time-sessions/:sessionId', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = timeActionSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const session = await updateTimeSession(req.auth!.uid, req.params.sessionId, parsed.data.action);
      res.json({ ok: true, requestId: req.requestId, session });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/earnings', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const ledger = await listEarnings(req.auth!.uid);
      res.json({ ok: true, requestId: req.requestId, ledger, summary: summarizeEarnings(ledger) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/payouts', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({
        ok: true,
        requestId: req.requestId,
        payouts: await listPayouts(req.auth!.uid),
        providerReadiness: {
          configured: false,
          supportedCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
          countryNotice: 'International payout onboarding is enabled when you qualify for payable project work.',
        },
      });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/notifications', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, notifications: await listNotifications(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/notifications/:notificationId/read', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, notifications: await markNotificationRead(req.auth!.uid, req.params.notificationId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/notifications/read-all', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, notifications: await markNotificationRead(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/support', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, tickets: await listSupportTickets(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/support', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = supportTicketSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const ticket = await createSupportTicket(req.auth!.uid, parsed.data);
      res.status(201).json({ ok: true, requestId: req.requestId, ticket });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/support/:ticketId/replies', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = replySchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const ticket = await addSupportReply(req.auth!.uid, req.params.ticketId, req.auth!.displayName, parsed.data.body);
      res.status(201).json({ ok: true, requestId: req.requestId, ticket });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/preferences', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, preferences: await getPreferences(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.put('/contributor/preferences', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = preferencesSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const preferences = await updatePreferences(req.auth!.uid, parsed.data as never);
      res.json({ ok: true, requestId: req.requestId, preferences });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Company workspace
  // -------------------------------------------------------------------------

  router.post('/companies/provision', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = provisionSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const result = await provisionCompany(req.auth!.uid, req.auth!.email, req.auth!.displayName, parsed.data);
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'company',
        action: 'company_provisioned',
        targetType: 'organization',
        targetId: result.organization.id,
        summary: `Provisioned organization "${result.organization.name}" with owner membership`,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, ...result });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get(
    '/companies/organization',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const bundle = await getOrganizationBundle(req.auth!.organizationId!);
        if (!bundle) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'org_not_found', message: 'Organization not found.' } });
          return;
        }
        res.json({ ok: true, requestId: req.requestId, ...bundle });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.put(
    '/companies/onboarding',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = companyOnboardingSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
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
      try {
        const organization = await updateOrganization(req.auth!.organizationId!, parsed.data);
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'company_onboarding_updated',
          targetType: 'organization',
          targetId: organization.id,
          summary: `Updated company onboarding (step ${organization.onboardingStep}/10, completed=${organization.onboardingCompleted})`,
          requestId: req.requestId,
        });
        res.json({ ok: true, requestId: req.requestId, organization });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/team/invitations',
    requireAuth,
    requireCompanyPermission(['owner', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = companyTeamInviteSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        const invitation = await createTeamInvitation(req.auth!.organizationId!, req.auth!.uid, parsed.data.email, parsed.data.role);
        const bundle = await getOrganizationBundle(req.auth!.organizationId!);
        let emailDelivery: { configured: boolean; status: string; id?: string; error?: string } = {
          configured: isEmailConfigured(),
          status: isEmailConfigured() ? 'not_attempted' : 'not_configured',
        };
        if (isEmailConfigured()) {
          const content = teamInvitationEmail({
            organizationName: bundle?.organization?.name || 'OppSift Company',
            role: parsed.data.role,
            acceptUrl: `${getPublicAppUrl()}/company/team`,
          });
          const result = await sendEmail({
            to: parsed.data.email,
            subject: content.subject,
            html: content.html,
            text: content.text,
            idempotencyKey: `team-invitation:${invitation.id}`,
          });
          emailDelivery = { configured: true, status: result.status, id: result.id, error: result.ok ? undefined : result.message };
        }
        res.status(201).json({ ok: true, requestId: req.requestId, invitation, emailDeliveryConfigured: isEmailConfigured(), emailDelivery });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/projects',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, projects: await listOrganizationProjects(req.auth!.organizationId!) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/projects',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = companyProjectCreateSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        const project = await createCompanyProject(req.auth!.organizationId!, req.auth!.uid, parsed.data);
        res.status(201).json({ ok: true, requestId: req.requestId, project });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.patch(
    '/companies/projects/:projectId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const project = await updateCompanyProject(req.auth!.organizationId!, req.params.projectId, req.body as Record<string, unknown>);
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'company_project_updated',
          targetType: 'project',
          targetId: project.id,
          summary: `Updated project "${project.title}"`,
          requestId: req.requestId,
        });
        res.json({ ok: true, requestId: req.requestId, project });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/talent',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
        const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
        const result = await listTalentCandidates(req.auth!.organizationId!, projectId, q, {
          skill: typeof req.query.skill === 'string' ? req.query.skill.trim() : '',
          domain: typeof req.query.domain === 'string' ? req.query.domain.trim() : '',
          availability: typeof req.query.availability === 'string' ? req.query.availability.trim() : '',
          country: typeof req.query.country === 'string' ? req.query.country.trim() : '',
          page: Number(req.query.page || 1) || 1,
          pageSize: Number(req.query.pageSize || 6) || 6,
        });
        const invitations = await listCompanyInvitations(req.auth!.organizationId!);
        res.json({ ok: true, requestId: req.requestId, ...result, invitations });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/talent/:contributorUid',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const portfolio = await getCompanyContributorPortfolio(req.params.contributorUid);
        const profile = buildCompanyContributorProfile(portfolio);
        if (!profile) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Contributor profile is unavailable.' } });
          return;
        }
        res.json({ ok: true, requestId: req.requestId, profile });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/talent/:contributorUid/shortlist',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const shortlisted = await toggleShortlist(req.auth!.organizationId!, req.params.contributorUid, req.auth!.uid);
        res.json({ ok: true, requestId: req.requestId, shortlisted });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/invitations',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, invitations: await listCompanyInvitations(req.auth!.organizationId!) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/invitations',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = companyInvitationCreateSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        const invitation = await createCompanyInvitation(
          req.auth!.organizationId!,
          parsed.data.projectId,
          parsed.data.contributorUid,
          parsed.data.message,
        );
        const project = await getProjectById(parsed.data.projectId);
        const recipientEmail = await getUserEmail(parsed.data.contributorUid);
        let emailDelivery: { configured: boolean; status: string; id?: string; error?: string } = {
          configured: isEmailConfigured(),
          status: isEmailConfigured() ? 'not_attempted' : 'not_configured',
        };
        if (isEmailConfigured() && recipientEmail) {
          const content = companyInvitationEmail({
            companyName: project?.organizationName || 'OppSift Company',
            projectTitle: invitation.projectTitle,
            message: invitation.message,
            acceptUrl: `${getPublicAppUrl()}/contributor/projects`,
          });
          const result = await sendEmail({
            to: recipientEmail,
            subject: content.subject,
            html: content.html,
            text: content.text,
            idempotencyKey: `company-invitation:${invitation.id}:${invitation.sentAt}`,
          });
          emailDelivery = {
            configured: true,
            status: result.status,
            id: result.id,
            error: result.ok ? undefined : result.message,
          };
        } else if (isEmailConfigured() && !recipientEmail) {
          emailDelivery = { configured: true, status: 'invalid_recipient', error: 'Contributor email not found.' };
        }
        res.status(201).json({ ok: true, requestId: req.requestId, invitation, emailDeliveryConfigured: isEmailConfigured(), emailDelivery });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/invitations/:invitationId/cancel',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const invitation = await cancelCompanyInvitation(req.auth!.organizationId!, req.params.invitationId);
        res.json({ ok: true, requestId: req.requestId, invitation });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/invitations/:invitationId/resend',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const invitation = await resendCompanyInvitation(req.auth!.organizationId!, req.params.invitationId);
        const project = await getProjectById(invitation.projectId);
        const recipientEmail = await getUserEmail(invitation.contributorUid);
        let emailDelivery: { configured: boolean; status: string; id?: string; error?: string } = {
          configured: isEmailConfigured(),
          status: isEmailConfigured() ? 'not_attempted' : 'not_configured',
        };
        if (isEmailConfigured() && recipientEmail) {
          const content = companyInvitationEmail({
            companyName: project?.organizationName || 'OppSift Company',
            projectTitle: invitation.projectTitle,
            message: invitation.message,
            acceptUrl: `${getPublicAppUrl()}/contributor/projects`,
          });
          const result = await sendEmail({
            to: recipientEmail,
            subject: content.subject,
            html: content.html,
            text: content.text,
            idempotencyKey: `company-invitation-resend:${invitation.id}:${invitation.sentAt}`,
          });
          emailDelivery = { configured: true, status: result.status, id: result.id, error: result.ok ? undefined : result.message };
        } else if (isEmailConfigured() && !recipientEmail) {
          emailDelivery = { configured: true, status: 'invalid_recipient', error: 'Contributor email not found.' };
        }
        const notice = isEmailConfigured()
          ? undefined
          : 'External email delivery is not configured. The invitation stays available in the contributor workspace.';
        res.json({
          ok: true,
          requestId: req.requestId,
          invitation,
          emailDeliveryConfigured: isEmailConfigured(),
          emailDelivery,
          ...(notice ? { notice } : {}),
        });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/workspace',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, ...(await getCompanyWorkspace(req.auth!.organizationId!)) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/quality/:reviewId/decision',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = qaReviewDecisionSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        const review = await decideQaReview(
          req.params.reviewId,
          req.auth!.organizationId!,
          req.auth!.uid,
          req.auth!.role,
          parsed.data,
        );
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'qa_review_decision',
          targetType: 'submission_review',
          targetId: review.id,
          summary: `Marked submission ${review.submissionReference} as ${parsed.data.status}`,
          requestId: req.requestId,
        });
        res.json({ ok: true, requestId: req.requestId, review });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/datasets',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const result = await queryDatasets(req.auth!.organizationId!, {
          q: typeof req.query.q === 'string' ? req.query.q : '',
          projectId: typeof req.query.projectId === 'string' ? req.query.projectId : '',
          status: typeof req.query.status === 'string' ? req.query.status : '',
          sort: typeof req.query.sort === 'string' ? req.query.sort : 'created_desc',
          page: Number(req.query.page || 1) || 1,
          pageSize: Number(req.query.pageSize || 10) || 10,
        });
        res.json({ ok: true, requestId: req.requestId, ...result });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/datasets/:datasetId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const dataset = await getDataset(req.auth!.organizationId!, req.params.datasetId);
        if (!dataset) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Dataset not found in your organization.' } });
          return;
        }
        res.json({
          ok: true,
          requestId: req.requestId,
          dataset,
          storage: {
            configured: isStorageConfigured(),
            fileUploadsAvailable: isStorageConfigured(),
            structuredContentAvailable: false,
            notice: isStorageConfigured()
              ? 'Dataset files are stored in private Supabase Storage. Downloads use short-lived signed URLs.'
              : 'Dataset records store metadata only. Cloud file storage is not configured, so files cannot be uploaded or downloaded.',
          },
        });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/datasets',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = datasetCreateSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        const dataset = await createDataset(req.auth!.organizationId!, parsed.data);
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'company_dataset_created',
          targetType: 'company_dataset',
          targetId: dataset.id,
          summary: `Registered dataset metadata "${dataset.name}"`,
          requestId: req.requestId,
        });
        res.status(201).json({ ok: true, requestId: req.requestId, dataset });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.patch(
    '/companies/datasets/:datasetId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      const parsed = datasetUpdateSchema.safeParse(req.body);
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      try {
        const dataset = await updateDataset(req.auth!.organizationId!, req.params.datasetId, parsed.data);
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'company_dataset_updated',
          targetType: 'company_dataset',
          targetId: dataset.id,
          summary: `Updated dataset "${dataset.name}"`,
          requestId: req.requestId,
        });
        res.json({ ok: true, requestId: req.requestId, dataset });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  // -------------------------------------------------------------------------
  // Company dataset files (Supabase Storage)
  // -------------------------------------------------------------------------

  router.get(
    '/companies/datasets/:datasetId/files',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const dataset = await getDataset(req.auth!.organizationId!, req.params.datasetId);
        if (!dataset) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Dataset not found in your organization.' } });
          return;
        }
        const files = await listFilesForDataset(req.params.datasetId, req.auth!.organizationId!);
        res.json({ ok: true, requestId: req.requestId, files, storage: { configured: isStorageConfigured() } });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/datasets/:datasetId/files',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const dataset = await getDataset(req.auth!.organizationId!, req.params.datasetId);
        if (!dataset) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Dataset not found in your organization.' } });
          return;
        }
        if (dataset.status === 'archived') {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Archived datasets are read-only.' } });
          return;
        }
        const body = req.body as Record<string, unknown>;
        const filename = typeof body?.filename === 'string' ? body.filename : '';
        const contentType = typeof body?.contentType === 'string' ? body.contentType : '';
        const dataBase64 = typeof body?.dataBase64 === 'string' ? body.dataBase64 : '';
        if (!dataBase64) {
          res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'File data is required.' } });
          return;
        }
        const file = await uploadFile({
          bucket: STORAGE_BUCKETS.datasets,
          filename,
          contentType,
          dataBase64,
          ownerUid: req.auth!.uid,
          organizationId: req.auth!.organizationId!,
          projectId: dataset.projectId || null,
          datasetId: dataset.id,
        });
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'company_dataset_file_uploaded',
          targetType: 'company_dataset_file',
          targetId: file.id,
          summary: `Uploaded file "${file.originalFilename}" to dataset "${dataset.name}"`,
          requestId: req.requestId,
        });
        res.status(201).json({ ok: true, requestId: req.requestId, file });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/files/:fileId/download',
    async (req: AuthenticatedRequest, res) => {
      try {
        const file = await getFileRecord(req.params.fileId);
        if (!file) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'File not found.' } });
          return;
        }
        const auth = req.auth;
        const isPublicPortfolio = file.isPortfolio && file.visibility === 'public';
        let allowed = false;
        if (isPublicPortfolio) {
          allowed = true;
        } else if (auth) {
          allowed = file.ownerUid === auth.uid;
          if (!allowed && file.organizationId) {
            allowed = auth.organizationId === file.organizationId;
          }
        }
        if (!allowed) {
          res.status(auth ? 403 : 401).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden', message: 'You are not authorized to download this file.' } });
          return;
        }
        const url = await createSignedDownloadUrl(file, 300);
        res.json({ ok: true, requestId: req.requestId, url, expiresIn: 300, file });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.delete(
    '/files/:fileId',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const file = await getFileRecord(req.params.fileId);
        if (!file) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'File not found.' } });
          return;
        }
        if (file.organizationId && file.organizationId !== req.auth!.organizationId) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'File not found.' } });
          return;
        }
        await deleteFile(req.params.fileId, req.auth!.uid, req.auth!.organizationId || null);
        res.json({ ok: true, requestId: req.requestId });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  // -------------------------------------------------------------------------
  // Contributor task deliverable files (Supabase Storage)
  // -------------------------------------------------------------------------

  router.post(
    '/contributor/tasks/:taskId/files',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        // verify assignment ownership
        const admin = (await import('../../repositories/supabasePlatformRepository')).adminClient();
        const { data: assignment } = await admin.from('task_assignments').select('task_id, contributor_id, status, tasks(project_id, status, company_projects(organization_id))').eq('task_id', req.params.taskId).eq('contributor_id', req.auth!.uid).maybeSingle();
        if (!assignment) {
          res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden', message: 'Task is not assigned to this contributor.' } });
          return;
        }
        const task = (assignment as any).tasks;
        const project = Array.isArray(task?.company_projects) ? task.company_projects[0] : task?.company_projects;
        const orgId = project?.organization_id || null;
        const assignmentStatus = String((assignment as any).status || 'available');
        if (assignmentStatus === 'available') {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'task_not_accepted', message: 'Accept this task before uploading deliverable files.' } });
          return;
        }
        if (!['accepted', 'in_progress', 'revision_required'].includes(assignmentStatus) || String(task?.status || '') === 'archived') {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Files cannot be uploaded while the submission is awaiting review or already approved.' } });
          return;
        }
        const { data: latestSubmission } = await admin.from('task_submissions').select('status').eq('task_id', req.params.taskId).eq('contributor_id', req.auth!.uid).maybeSingle();
        if (latestSubmission && !['draft', 'revision_required'].includes(String(latestSubmission.status))) {
          res.status(409).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_transition', message: 'Files cannot be uploaded while the submission is awaiting review or already approved.' } });
          return;
        }
        const body = req.body as Record<string, unknown>;
        const filename = typeof body?.filename === 'string' ? body.filename : '';
        const contentType = typeof body?.contentType === 'string' ? body.contentType : '';
        const dataBase64 = typeof body?.dataBase64 === 'string' ? body.dataBase64 : '';
        if (!dataBase64) {
          res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'File data is required.' } });
          return;
        }
        const file = await uploadFile({
          bucket: STORAGE_BUCKETS.deliverables,
          filename,
          contentType,
          dataBase64,
          ownerUid: req.auth!.uid,
          organizationId: orgId,
          projectId: task?.project_id || null,
          taskId: req.params.taskId,
        });
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'contributor_task_file_uploaded',
          targetType: 'task_file',
          targetId: file.id,
          summary: `Uploaded file "${file.originalFilename}" for task ${req.params.taskId}`,
          requestId: req.requestId,
        });
        res.status(201).json({ ok: true, requestId: req.requestId, file });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/contributor/tasks/:taskId/files',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const files = await listFilesForTask(req.params.taskId, req.auth!.uid);
        res.json({ ok: true, requestId: req.requestId, files, storage: { configured: isStorageConfigured() } });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  // Company access to a task's submitted deliverable files
  router.get(
    '/companies/projects/:projectId/tasks/:taskId/files',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        // verify project belongs to org
        const project = await getProjectById(req.params.projectId);
        if (!project || project.organizationId !== req.auth!.organizationId) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Project not found in your organization.' } });
          return;
        }
        const admin = (await import('../../repositories/supabasePlatformRepository')).adminClient();
        const { data: taskRow } = await admin.from('tasks').select('id, project_id').eq('id', req.params.taskId).maybeSingle();
        if (!taskRow || taskRow.project_id !== req.params.projectId) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Task not found in this project.' } });
          return;
        }
        const files = await listFilesForTask(req.params.taskId);
        // Only files linked to a submitted deliverable, and belonging to this tenant, are visible to the company.
        const filtered = files.filter((f) => Boolean(f.submissionId) && (!f.organizationId || f.organizationId === req.auth!.organizationId));
        res.json({ ok: true, requestId: req.requestId, files: filtered, storage: { configured: isStorageConfigured() } });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  // -------------------------------------------------------------------------
  // Contributor portfolio files (Supabase Storage)
  // -------------------------------------------------------------------------

  router.post(
    '/contributor/portfolio/files',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as Record<string, unknown>;
        const filename = typeof body?.filename === 'string' ? body.filename : '';
        const contentType = typeof body?.contentType === 'string' ? body.contentType : '';
        const dataBase64 = typeof body?.dataBase64 === 'string' ? body.dataBase64 : '';
        const visibility = body?.visibility === 'public' ? 'public' : 'private';
        if (!dataBase64) {
          res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'File data is required.' } });
          return;
        }
        const file = await uploadFile({
          bucket: STORAGE_BUCKETS.portfolio,
          filename,
          contentType,
          dataBase64,
          ownerUid: req.auth!.uid,
          isPortfolio: true,
          visibility,
        });
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'contributor_portfolio_file_uploaded',
          targetType: 'portfolio_file',
          targetId: file.id,
          summary: `Uploaded portfolio file "${file.originalFilename}" (${visibility})`,
          requestId: req.requestId,
        });
        res.status(201).json({ ok: true, requestId: req.requestId, file });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/contributor/portfolio/files',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const files = await listPortfolioFiles(req.auth!.uid);
        res.json({ ok: true, requestId: req.requestId, files, storage: { configured: isStorageConfigured() } });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.patch(
    '/contributor/portfolio/files/:fileId',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const file = await getFileRecord(req.params.fileId);
        if (!file || file.ownerUid !== req.auth!.uid || !file.isPortfolio) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'File not found.' } });
          return;
        }
        const body = req.body as Record<string, unknown>;
        const visibility = body?.visibility === 'public' || body?.visibility === 'private' ? body.visibility : null;
        if (visibility) {
          const admin = (await import('../../repositories/supabasePlatformRepository')).adminClient();
          await admin.from('file_records').update({ visibility, updated_at: new Date().toISOString() }).eq('id', file.id);
        }
        const updated = await getFileRecord(file.id);
        res.json({ ok: true, requestId: req.requestId, file: updated });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.delete(
    '/contributor/portfolio/files/:fileId',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const file = await getFileRecord(req.params.fileId);
        if (!file || file.ownerUid !== req.auth!.uid || !file.isPortfolio) {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'File not found.' } });
          return;
        }
        await deleteFile(req.params.fileId, req.auth!.uid, null);
        res.json({ ok: true, requestId: req.requestId });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  // Public download for explicitly public portfolio files
  router.get(
    '/portfolio/files/:fileId/public-download',
    async (req: AuthenticatedRequest, res) => {
      try {
        const file = await getFileRecord(req.params.fileId);
        if (!file || !file.isPortfolio || file.visibility !== 'public') {
          res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'File not found.' } });
          return;
        }
        const url = await createSignedDownloadUrl(file, 300);
        res.json({ ok: true, requestId: req.requestId, url, expiresIn: 300, file });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/analytics',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const summary = await getCompanyAnalytics(req.auth!.organizationId!, {
          period: typeof req.query.period === 'string' ? req.query.period : 'current',
          from: typeof req.query.from === 'string' ? req.query.from : '',
          to: typeof req.query.to === 'string' ? req.query.to : '',
          projectId: typeof req.query.projectId === 'string' ? req.query.projectId : '',
          status: typeof req.query.status === 'string' ? req.query.status : '',
          domain: typeof req.query.domain === 'string' ? req.query.domain : '',
        });
        res.json({ ok: true, requestId: req.requestId, summary });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/billing',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'billing_manager']),
    async (req: AuthenticatedRequest, res) => {
      try {
        res.json({ ok: true, requestId: req.requestId, billingSummary: await getCompanyBilling(req.auth!.organizationId!) });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/notifications',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const result = await queryOrganizationNotifications(req.auth!.organizationId!, req.auth!.uid, {
          filter: typeof req.query.filter === 'string' ? req.query.filter : '',
          category: typeof req.query.category === 'string' ? req.query.category : '',
          page: Number(req.query.page || 1) || 1,
          pageSize: Number(req.query.pageSize || 10) || 10,
        });
        res.json({ ok: true, requestId: req.requestId, ...result });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/notifications/read-all',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const result = await markOrganizationNotificationRead(req.auth!.organizationId!, req.auth!.uid);
        res.json({ ok: true, requestId: req.requestId, ...result });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.post(
    '/companies/notifications/:notificationId/read',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const result = await markOrganizationNotificationRead(
          req.auth!.organizationId!,
          req.auth!.uid,
          req.params.notificationId,
        );
        res.json({ ok: true, requestId: req.requestId, ...result });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.get(
    '/companies/preferences',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
      if (typeof req.query.userId === 'string' && req.query.userId && req.query.userId !== req.auth!.uid) {
        res.status(403).json({ ok: false, requestId: req.requestId, error: { code: 'forbidden_preference_owner', message: 'You can only view your own preferences.' } });
        return;
      }
      try {
        const orgId = req.auth!.organizationId!;
        const preferences = await getCompanyUserPreferences(req.auth!.uid, orgId);
        const bundle = await getOrganizationBundle(orgId);
        const role = req.auth!.teamRole || 'viewer';
        res.json({
          ok: true,
          requestId: req.requestId,
          preferences,
          organization: bundle?.organization
            ? {
                id: bundle.organization.id,
                name: bundle.organization.name,
                timezone: bundle.organization.timezone,
                billingCurrency: bundle.organization.billingCurrency,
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
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  router.put(
    '/companies/preferences',
    requireAuth,
    requireCompanyPermission(['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer']),
    async (req: AuthenticatedRequest, res) => {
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
      if (!parsed.success) return validation(req, res, parsed.error.flatten());
      if (parsed.data.timezone !== undefined && !isValidTimezone(parsed.data.timezone)) {
        res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Timezone must be a valid IANA timezone name.' } });
        return;
      }
      try {
        const preferences = await updateCompanyUserPreferences(
          req.auth!.uid,
          req.auth!.organizationId!,
          parsed.data as never,
        );
        await writeAudit({
          actorId: req.auth!.uid,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'company_preferences_updated',
          targetType: 'company_user_preferences',
          targetId: req.auth!.uid,
          summary: 'Updated personal company workspace preferences',
          requestId: req.requestId,
        });
        res.json({ ok: true, requestId: req.requestId, preferences });
      } catch (error) {
        sendError(req, res, error);
      }
    },
  );

  // -------------------------------------------------------------------------
  // Administrator workspace
  // -------------------------------------------------------------------------

  router.use('/admin', requireAuth, requireRole('admin'));

  router.get('/admin/overview', async (req: AuthenticatedRequest, res) => {
    try {
      const [portfolios, organizations, projects, opportunities, verifications, disputes] = await Promise.all([
        listAllPortfolios(),
        listAllOrganizations(),
        listAllProjects(),
        listOpportunities(false),
        listVerificationQueue(),
        listDisputes(),
      ]);
      const admin = adminClient();
      const { count: pendingQa } = await admin.from('qa_reviews').select('id', { count: 'exact', head: true }).eq('status', 'pending_review');
      res.json({
        ok: true,
        requestId: req.requestId,
        metrics: {
          totalContributors: portfolios.length,
          totalCompanies: organizations.length,
          pendingVerifications: verifications.filter((v) => v.status === 'pending_review').length,
          activeAndReviewProjects: projects.length,
          publishedOpportunities: opportunities.filter((o) => o.publicationStatus === 'published').length,
          draftOpportunities: opportunities.filter((o) => o.publicationStatus === 'draft').length,
          pendingQaReviews: pendingQa || 0,
          openDisputes: disputes.filter((d) => d.status === 'open').length,
        },
      });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/contributors', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, contributors: await listAllPortfolios() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/companies', async (req: AuthenticatedRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const orgs = await listAdminOrganizations({ q, status });
      res.json({ ok: true, requestId: req.requestId, companies: orgs, organizations: orgs });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/companies/:orgId', async (req: AuthenticatedRequest, res) => {
    try {
      const org = await getAdminOrganization(req.params.orgId);
      const members = await getAdminOrganizationMembers(req.params.orgId);
      res.json({ ok: true, requestId: req.requestId, company: org, organization: org, members });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/companies/:orgId/status-events', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, events: await getOrganizationStatusEvents(req.params.orgId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/companies/:orgId/members', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, members: await getAdminOrganizationMembers(req.params.orgId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/companies/:orgId/status', async (req: AuthenticatedRequest, res) => {
    const status = req.body?.verificationStatus;
    if (!['verified', 'pending_review', 'action_required'].includes(status)) {
      res.status(400).json({ ok: false, error: { code: 'invalid_status', message: 'Invalid verification status.' } });
      return;
    }
    try {
      const company = await updateOrganization(req.params.orgId, { verificationStatus: status }, {
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, company });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/companies/:orgId/suspend', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const org = await suspendOrganization(req.params.orgId, req.auth!.uid, req.auth!.email, parsed.data.reason);
      res.json({ ok: true, requestId: req.requestId, company: org, organization: org });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/companies/:orgId/reactivate', async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const org = await reactivateOrganization(req.params.orgId, req.auth!.uid, req.auth!.email, parsed.data.reason);
      res.json({ ok: true, requestId: req.requestId, company: org, organization: org });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/opportunities', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, opportunities: await listOpportunities(false) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/opportunities/import-csv', async (req: AuthenticatedRequest, res) => {
    const parsed = adminCsvImportSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const existing = await listOpportunities(false);
      const { report, validOpportunities } = parseAndValidateOpportunitiesCsv(parsed.data.csvText, {
        existingSlugs: new Set(existing.map((o) => o.slug)),
        publishImmediately: parsed.data.publishImmediately,
      });
      if (!parsed.data.dryRun && validOpportunities.length > 0) {
        const { error } = await adminClient()
          .from('opportunities')
          .insert(validOpportunities.map((o) => opportunityToRow(o, req.auth!.uid)));
        if (error) throw error;
        await writeAudit({
          actorId: req.auth!.uid,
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
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/assessments', async (req: AuthenticatedRequest, res) => {
    try {
      const [assessments, questionBank] = await Promise.all([listAdminAssessments(), listQuestionBank()]);
      res.json({ ok: true, requestId: req.requestId, assessments, questionBank });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/question-bank', async (req: AuthenticatedRequest, res) => {
    const parsed = adminQuestionCreateSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const { data, error } = await adminClient()
        .from('assessment_questions')
        .insert({
          domain: parsed.data.domain,
          format: parsed.data.format,
          difficulty: parsed.data.difficulty,
          prompt: parsed.data.prompt,
          rubric_notes: parsed.data.rubricNotes,
          tags: parsed.data.tags,
          status: 'approved',
        })
        .select('*')
        .single<Record<string, unknown>>();
      if (error) throw error;
      const question = {
        id: String(data.id),
        domain: String(data.domain),
        format: parsed.data.format,
        difficulty: parsed.data.difficulty,
        prompt: String(data.prompt),
        rubricNotes: String(data.rubric_notes || ''),
        tags: parsed.data.tags,
        status: 'approved' as const,
        updatedAt: new Date(String(data.updated_at)).toISOString(),
      };
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'admin_question_created',
        targetType: 'assessment_question',
        targetId: question.id,
        summary: 'Added a question to the assessment question bank',
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, question });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/assessments', async (req: AuthenticatedRequest, res) => {
    const parsed = adminAssessmentCreateSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const { data, error } = await adminClient()
        .from('assessments')
        .insert({
          title: parsed.data.title,
          category: parsed.data.category,
          version: parsed.data.version,
          passing_score_percent: parsed.data.passingScorePercent,
          time_limit_minutes: parsed.data.timeLimitMinutes,
          status: 'draft',
        })
        .select('*')
        .single<Record<string, unknown>>();
      if (error) throw error;
      const { error: qe } = await adminClient()
        .from('assessment_questions')
        .update({ assessment_id: data.id })
        .in('id', parsed.data.questionIds);
      if (qe) throw qe;
      const assessment = {
        id: String(data.id),
        title: String(data.title),
        category: String(data.category),
        version: String(data.version),
        passingScorePercent: Number(data.passing_score_percent),
        timeLimitMinutes: data.time_limit_minutes === null ? null : Number(data.time_limit_minutes),
        status: 'draft' as const,
        questionIds: parsed.data.questionIds,
        updatedAt: new Date(String(data.updated_at)).toISOString(),
      };
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'admin_assessment_created',
        targetType: 'assessment',
        targetId: assessment.id,
        summary: `Created draft assessment "${assessment.title}"`,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, assessment });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/assessment-attempts', async (req: AuthenticatedRequest, res) => {
    try {
      const status = String(req.query.status || '').trim();
      const admin = adminClient();
      let q = admin.from('assessment_attempts').select('*').order('started_at', { ascending: false });
      if (status) q = q.eq('status', status);
      const { data: attempts, error } = await q;
      if (error) throw error;
      const { data: assessments } = await admin.from('assessments').select('id,title');
      const { data: results } = await admin.from('assessment_results').select('*');
      const titleById = new Map((assessments || []).map((a: Record<string, unknown>) => [String(a.id), String(a.title)]));
      const resultByAttempt = new Map((results || []).map((r: Record<string, unknown>) => [String(r.attempt_id), r]));
      res.json({
        ok: true,
        requestId: req.requestId,
        attempts: ((attempts || []) as Record<string, unknown>[]).map((a) => ({
          attemptId: String(a.id),
          assessmentId: String(a.assessment_id),
          assessmentTitle: titleById.get(String(a.assessment_id)) || String(a.assessment_id),
          status: String(a.status),
          startedAt: new Date(String(a.started_at)).toISOString(),
          lastSavedAt: new Date(String(a.last_saved_at)).toISOString(),
          submittedAt: a.submitted_at ? new Date(String(a.submitted_at)).toISOString() : null,
          answers: a.answers || {},
          result: resultByAttempt.get(String(a.id))
            ? {
                attemptId: String(resultByAttempt.get(String(a.id))!.attempt_id),
                assessmentId: String(resultByAttempt.get(String(a.id))!.assessment_id),
                assessmentTitle: titleById.get(String(resultByAttempt.get(String(a.id))!.assessment_id)) || String(resultByAttempt.get(String(a.id))!.assessment_id),
                submissionReference: String(resultByAttempt.get(String(a.id))!.submission_reference),
                status: String(resultByAttempt.get(String(a.id))!.status),
                scoreReleased: Boolean(resultByAttempt.get(String(a.id))!.score_released),
                officialOutcomeLabel: String(resultByAttempt.get(String(a.id))!.official_outcome_label || ''),
                feedback: resultByAttempt.get(String(a.id))!.feedback === null ? null : String(resultByAttempt.get(String(a.id))!.feedback),
                retakeEligible: Boolean(resultByAttempt.get(String(a.id))!.retake_eligible),
                nextRecommendedAction: String(resultByAttempt.get(String(a.id))!.next_recommended_action || ''),
                evaluatedAt: resultByAttempt.get(String(a.id))!.evaluated_at ? new Date(String(resultByAttempt.get(String(a.id))!.evaluated_at)).toISOString() : null,
              }
            : null,
        })),
      });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/assessment-attempts/:attemptId', async (req: AuthenticatedRequest, res) => {
    try {
      const admin = adminClient();
      const { data: attempt, error } = await admin.from('assessment_attempts').select('*').eq('id', req.params.attemptId).maybeSingle();
      if (error) throw error;
      if (!attempt) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Attempt not found.' } });
        return;
      }
      const { data: assessment } = await admin.from('assessments').select('*').eq('id', attempt.assessment_id).maybeSingle();
      const { data: questions } = await admin.from('assessment_questions').select('*').eq('assessment_id', attempt.assessment_id);
      const { data: result } = await admin.from('assessment_results').select('*, assessments(title)').eq('attempt_id', req.params.attemptId).maybeSingle();
      res.json({
        ok: true,
        requestId: req.requestId,
        attempt: {
          attemptId: String(attempt.id),
          assessmentId: String(attempt.assessment_id),
          status: String(attempt.status),
          startedAt: new Date(String(attempt.started_at)).toISOString(),
          lastSavedAt: new Date(String(attempt.last_saved_at)).toISOString(),
          submittedAt: attempt.submitted_at ? new Date(String(attempt.submitted_at)).toISOString() : null,
          answers: attempt.answers || {},
        },
        assessment: assessment
          ? {
              id: String(assessment.id),
              title: String(assessment.title),
              category: String(assessment.category),
              passingScorePercent: Number(assessment.passing_score_percent),
              questionIds: ((questions || []) as Record<string, unknown>[]).map((q) => String(q.id)),
            }
          : null,
        questions: ((questions || []) as Record<string, unknown>[]).map((q) => ({
          id: String(q.id),
          format: String(q.format),
          prompt: String(q.prompt),
        })),
        result: result
          ? {
              attemptId: String(result.attempt_id),
              assessmentId: String(result.assessment_id),
              assessmentTitle: String((result.assessments as Record<string, unknown> | undefined)?.title || assessment?.title || ''),
              submissionReference: String(result.submission_reference),
              status: String(result.status),
              scoreReleased: Boolean(result.score_released),
              officialOutcomeLabel: String(result.official_outcome_label || ''),
              feedback: result.feedback === null ? null : String(result.feedback),
              retakeEligible: Boolean(result.retake_eligible),
              nextRecommendedAction: String(result.next_recommended_action || ''),
              evaluatedAt: result.evaluated_at ? new Date(String(result.evaluated_at)).toISOString() : null,
            }
          : null,
      });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/assessment-attempts/:attemptId/grade', async (req: AuthenticatedRequest, res) => {
    const parsed = z
      .object({
        status: z.enum(['passed', 'not_passed', 'under_evaluation']),
        score: z.number().min(0).max(100).nullable().optional(),
        feedback: z.string().max(4000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const admin = adminClient();
      const { data: attempt, error: ae } = await admin.from('assessment_attempts').select('*').eq('id', req.params.attemptId).maybeSingle();
      if (ae) throw ae;
      if (!attempt) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Attempt not found.' } });
        return;
      }
      const now = new Date().toISOString();
      const { error: ue } = await admin.from('assessment_attempts').update({ status: parsed.data.status, last_saved_at: now }).eq('id', req.params.attemptId);
      if (ue) throw ue;
      const { data: existing } = await admin.from('assessment_results').select('*').eq('attempt_id', req.params.attemptId).maybeSingle();
      const payload = {
        attempt_id: req.params.attemptId,
        assessment_id: attempt.assessment_id,
        contributor_id: attempt.contributor_id,
        submission_reference: existing?.submission_reference || `AS-${String(req.params.attemptId).slice(0, 8).toUpperCase()}`,
        status: parsed.data.status,
        score_released: parsed.data.status !== 'under_evaluation',
        official_outcome_label:
          parsed.data.status === 'passed' ? 'Passed' : parsed.data.status === 'not_passed' ? 'Not passed' : 'Awaiting evaluation',
        feedback:
          parsed.data.feedback !== undefined
            ? parsed.data.feedback
            : existing?.feedback || null,
        retake_eligible: parsed.data.status === 'not_passed',
        next_recommended_action:
          parsed.data.status === 'passed'
            ? 'View eligible opportunities.'
            : parsed.data.status === 'not_passed'
              ? 'Review feedback before retaking.'
              : 'Wait for reviewer feedback.',
        evaluated_at: now,
      };
      const { data: result, error: re } = await admin.from('assessment_results').upsert(payload, { onConflict: 'attempt_id' }).select('*').single();
      if (re) throw re;
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'admin_assessment_graded',
        targetType: 'assessment_attempt',
        targetId: req.params.attemptId,
        summary: `Graded assessment attempt ${req.params.attemptId} as ${parsed.data.status}`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, result: { attemptId: String(result.attempt_id), status: String(result.status), feedback: result.feedback === null ? null : String(result.feedback) } });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/projects', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, projects: await listAllProjects() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.patch('/admin/projects/:projectId/status', async (req: AuthenticatedRequest, res) => {
    const status = req.body?.status;
    if (!['under_review', 'active', 'paused', 'completed', 'archived'].includes(status)) {
      res.status(400).json({ ok: false, error: { code: 'invalid_status', message: 'Invalid project status.' } });
      return;
    }
    try {
      const project = await updateCompanyProject('', req.params.projectId, { status }, true);
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'admin_project_status_updated',
        targetType: 'project',
        targetId: project.id,
        summary: `Set project "${project.title}" status to ${status}`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, project });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/verifications', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, verifications: await listVerificationQueue() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/verifications/:id/decision', async (req: AuthenticatedRequest, res) => {
    const parsed = adminVerificationDecisionSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const verification = await decideVerification(req.params.id, parsed.data, {
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, verification });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/support-tickets', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, tickets: await listAllSupportTickets() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/support-tickets/:ticketId/replies', async (req: AuthenticatedRequest, res) => {
    const parsed = replySchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const ticket = await addAdminSupportReply(req.params.ticketId, `OppSift Support (${req.auth!.displayName})`, parsed.data.body);
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'admin_support_reply',
        targetType: 'support_ticket',
        targetId: ticket.id,
        summary: `Replied to support ticket ${ticket.referenceNumber}`,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, requestId: req.requestId, ticket });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/finance', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, finance: await getAdminFinance() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/disputes', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, disputes: await listDisputes() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/audit-logs', async (req: AuthenticatedRequest, res) => {
    try {
      const qs = (key: string) => (typeof req.query[key] === 'string' ? (req.query[key] as string) : undefined);
      const page = await listAuditLogs({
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
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/settings', async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, settings: await getPlatformSettings() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.put('/admin/settings', async (req: AuthenticatedRequest, res) => {
    const parsed = adminPlatformSettingsSchema.safeParse(req.body);
    if (!parsed.success) return validation(req, res, parsed.error.flatten());
    try {
      const settings = await updatePlatformSettings(parsed.data, req.auth!.uid);
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'admin_settings_updated',
        targetType: 'platform_settings',
        targetId: 'global',
        summary: 'Updated OppSift global governance settings',
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, settings });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Global Identity Verification (Phase 3)
  // -------------------------------------------------------------------------

  router.get('/contributor/verification/identity/case', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, case: await getCase(req.auth!.uid), encryptionAvailable: encryptionAvailable() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/verification/identity/case', requireAuth, async (req: AuthenticatedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const countryCode = typeof body?.countryCode === 'string' ? body.countryCode.trim().toUpperCase() : '';
    const documentType = typeof body?.documentType === 'string' ? body.documentType.trim() : '';
    if (!countryCode || !documentType) {
      res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'countryCode and documentType are required.' } });
      return;
    }
    try {
      const accountType = req.auth!.role === 'company' ? 'company' : 'contributor';
      const consentReference = typeof body?.consentReference === 'string' && body.consentReference.trim()
        ? body.consentReference.trim().slice(0, 200)
        : undefined;
      const c = await createCase(req.auth!.uid, accountType, countryCode, documentType, consentReference);
      const resumed = Boolean((c as { resumed?: boolean }).resumed);
      res.status(201).json({ ok: true, requestId: req.requestId, case: c, resumed });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/verification/identity/case/:caseId/evidence', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const records = await listEvidenceForCase(req.auth!.uid, req.params.caseId);
      res.json({ ok: true, requestId: req.requestId, records, encryptionAvailable: encryptionAvailable() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/verification/identity/case/:caseId/extracted', requireAuth, async (req: AuthenticatedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const extracted = (body?.extracted && typeof body.extracted === 'object') ? body.extracted as Record<string, unknown> : {};
    const corrected = (body?.corrected && typeof body.corrected === 'object') ? body.corrected as Record<string, unknown> : {};
    // Durable idempotency key: header or body. The server enforces replay safety.
    const headerKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].trim() : '';
    const bodyKey = typeof body?.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const idempotencyKey = headerKey || bodyKey;
    if (idempotencyKey.length > 200) {
      res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'invalid_idempotency_key', message: 'Idempotency key is too long.' } });
      return;
    }
    // Check results are computed on the server. Client-supplied flags are ignored.
    try {
      const c = await submitExtracted(req.params.caseId, req.auth!.uid, extracted, corrected, idempotencyKey || undefined);
      res.json({ ok: true, requestId: req.requestId, case: c });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/verification/identity/case/:caseId/structural', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      // MRZ validity is recomputed on the server from the stored extracted fields.
      const c = await recordStructuralValidation(req.params.caseId, req.auth!.uid);
      res.json({ ok: true, requestId: req.requestId, case: c });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/verification/identity/case/:caseId/evidence', requireAuth, async (req: AuthenticatedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const filename = typeof body?.filename === 'string' ? body.filename.trim() : '';
    const contentType = typeof body?.contentType === 'string' ? body.contentType.trim() : '';
    const dataBase64 = typeof body?.dataBase64 === 'string' ? body.dataBase64 : '';
    const side = typeof body?.side === 'string' ? body.side.trim() : 'other';
    if (!filename || !contentType || !dataBase64) {
      res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'filename, contentType and dataBase64 are required.' } });
      return;
    }
    try {
      const record = await uploadEvidence(req.auth!.uid, req.params.caseId, side, filename, contentType, dataBase64);
      res.status(201).json({ ok: true, requestId: req.requestId, record });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/contributor/verification/identity/delete', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await requestDeletion(req.auth!.uid);
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'identity_data_deleted',
        targetType: 'identity_verification',
        targetId: req.auth!.uid,
        summary: `Deleted identity data; receipt ${result.receiptReference}`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, ...result });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/identity/cases', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, cases: await listCasesForReview() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/identity/cases/:caseId/decision', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const decision = String(body?.decision || '');
    if (!['approve', 'reject', 'request_info', 'escalate'].includes(decision)) {
      res.status(400).json({ ok: false, requestId: req.requestId, error: { code: 'validation_error', message: 'Invalid decision.' } });
      return;
    }
    try {
      await decideCase(req.params.caseId, req.auth!.uid, decision as 'approve' | 'reject' | 'request_info' | 'escalate', typeof body?.reasonCode === 'string' ? body.reasonCode : undefined, typeof body?.notes === 'string' ? body.notes : undefined);
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'identity_review_decision',
        targetType: 'identity_verification_case',
        targetId: req.params.caseId,
        summary: `Identity case ${req.params.caseId} decided ${decision}`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // -------------------------------------------------------------------------
  // Global Identity Verification (Phase 3) — registry, detail, receipts
  // -------------------------------------------------------------------------

  router.get('/contributor/verification/identity/countries', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, registry: getCountryRegistry() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/verification/identity/case/:caseId/signals', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const c = await getCaseById(req.params.caseId);
      if (!c || c.userId !== req.auth!.uid) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Case not found.' } });
        return;
      }
      res.json({ ok: true, requestId: req.requestId, signals: await getSignalsForCase(req.params.caseId) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/contributor/verification/identity/deletions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, receipts: await listDeletionReceipts(req.auth!.uid) });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/identity/cases/:caseId', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    try {
      const c = await getCaseById(req.params.caseId);
      if (!c) {
        res.status(404).json({ ok: false, requestId: req.requestId, error: { code: 'not_found', message: 'Case not found.' } });
        return;
      }
      res.json({
        ok: true,
        requestId: req.requestId,
        case: c,
        signals: await getSignalsForCase(req.params.caseId),
        evidence: await listAdminEvidenceForCase(req.params.caseId),
        decisions: await listReviewerDecisions(req.params.caseId),
        submissionEvents: await listSubmissionEvents(req.params.caseId),
        sla: await getIdentitySlaEligibility(req.params.caseId),
      });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.get('/admin/identity/deletions', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ ok: true, requestId: req.requestId, receipts: await listDeletionReceipts() });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  // Administrative notification history includes superseded (duplicate) rows.
  router.get('/admin/notifications', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    try {
      const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : undefined;
      res.json({
        ok: true,
        requestId: req.requestId,
        notifications: await listNotificationsForAdmin(userId || undefined),
      });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/identity/cleanup-expired', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    try {
      const result = await cleanupExpiredEvidence();
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'identity_expired_evidence_cleanup',
        targetType: 'identity_evidence',
        targetId: 'expired',
        summary: `Cleaned ${result.deletedRecords} expired evidence records`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, ...result });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  router.post('/admin/identity/process-overdue', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    try {
      const { processOverdueCases } = await import('../../services/identityVerificationService');
      const result = await processOverdueCases();
      await writeAudit({
        actorId: req.auth!.uid,
        actorEmail: req.auth!.email,
        actorRole: 'admin',
        action: 'identity_overdue_processing',
        targetType: 'identity_verification_case',
        targetId: 'overdue',
        summary: `Processed ${result.processed} overdue identity cases`,
        requestId: req.requestId,
      });
      res.json({ ok: true, requestId: req.requestId, ...result });
    } catch (error) {
      sendError(req, res, error);
    }
  });

  return router;
}
