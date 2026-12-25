import express from 'express';
import crypto from 'node:crypto';
import { createApiV1Router } from './api/v1/router';
import { apiErrorHandler, corsPolicyMiddleware, requestContextMiddleware } from './middleware/security';
import { jsonBodyParser } from './middleware/jsonBody';
import { getSupabaseConfigStatus } from './config/supabase';
import { getPublicAppUrl, isPreviewAuthEnabled } from './env';
import { Opportunity } from '../src/types/opportunity';
import { getSupabaseAdminClient } from './config/supabase';
import { mapOpportunityRow } from './repositories/supabasePlatformRepository';
import { createContactSubmission } from './repositories/supabaseContactRepository';
import { consumeContactRateLimit } from './repositories/supabaseRateLimitRepository';
import { isSupabaseConfigured } from './config/supabase';
import { isEmailConfigured } from './config/email';
import { sendEmail } from './services/email';
import { contactAdminNotificationEmail, supportAcknowledgementEmail } from './services/email/templates';
import { isPaymentConfigured } from './config/payments';
import { isExternalIdentityProviderConfigured } from './config/identity';
import { isStorageConfigured } from './services/storage';
import { encryptionAvailable } from './services/identityVerificationService';

interface StoredEnquiry {
  referenceId: string;
  fullName: string;
  email: string;
  organizationName: string;
  topic: string;
  country: string;
  message: string;
  receivedAt: string;
}

const LINKEDIN_URL_REGEX = /^https:\/\/(www\.)?linkedin\.com\/in\/[a-zA-Z0-9\-%_]{2,100}\/?$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function resolveContactNotificationRecipients(): Promise<string[]> {
  const collected = new Set<string>();
  const envRaw =
    process.env.CONTACT_NOTIFICATION_EMAIL ||
    process.env.SUPPORT_EMAIL ||
    process.env.OPPSIFT_SUPPORT_EMAIL ||
    process.env.ADMIN_EMAIL ||
    process.env.OPPSIFT_ADMIN_EMAIL ||
    process.env.CONTACT_ADMIN_EMAIL ||
    process.env.NOTIFICATION_EMAIL ||
    '';
  for (const part of String(envRaw).split(/[\s,;]+/)) {
    const value = part.trim();
    if (value && EMAIL_REGEX.test(value)) collected.add(value);
  }
  // Fall back to registered platform administrators when no explicit recipient is configured.
  try {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data: roles } = await admin.from('user_roles').select('user_id').eq('role', 'admin');
      const ids = (roles || []).map((r: any) => String(r?.user_id || '')).filter(Boolean);
      if (ids.length > 0) {
        const { data: users } = await admin.from('app_users').select('email').in('id', ids);
        for (const row of users || []) {
          const value = String((row as any)?.email || '').trim();
          if (value && EMAIL_REGEX.test(value)) collected.add(value);
        }
      }
    }
  } catch {
    // Recipient resolution must never break submission handling.
  }
  return Array.from(collected);
}

export function createOppSiftBaseApp(sharedCatalog: Opportunity[] = []) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(requestContextMiddleware);
  app.use(corsPolicyMiddleware);
  // Replacement for express.json(): body-parser's iconv-lite dependency fails
  // to load on Cloudflare Workers.
  app.use(jsonBodyParser());

  app.use('/api/v1', createApiV1Router(sharedCatalog));

  app.get('/api/health', (_req, res) => {
    const supabaseStatus = getSupabaseConfigStatus();
    res.json({
      status: 'ok',
      operatingEntity: 'Orvantis Group LLC',
      apiVersion: 'v1',
      previewEnabled: isPreviewAuthEnabled(),
      identityProviderConfigured: Boolean(process.env.IDENTITY_VERIFICATION_API_KEY),
      supabaseConfigured: supabaseStatus.configured,
      supabaseRequiredKeys: supabaseStatus.requiredKeys,
      supabaseMissingKeys: supabaseStatus.missingKeys,
      emailConfigured: isEmailConfigured(),
      paymentConfigured: isPaymentConfigured(),
      externalIdentityConfigured: isExternalIdentityProviderConfigured(),
      storageConfigured: isStorageConfigured(),
      identityEvidenceConfigured: encryptionAvailable() && isStorageConfigured(),
    });
  });

  app.get('/api/opportunities', async (req, res) => {
    let persistentOpportunities: Opportunity[] = [];
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from('opportunities')
        .select('*')
        .eq('publication_status', 'published')
        .eq('is_synthetic', false);
      if (!error && data) {
        persistentOpportunities = data.map((row) => mapOpportunityRow(row as Record<string, unknown>));
      }
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const expertise = typeof req.query.expertise === 'string' ? req.query.expertise.trim().toLowerCase() : '';
    const remoteOnly = req.query.remote === 'true';
    const country = typeof req.query.country === 'string' ? req.query.country.trim().toLowerCase() : '';
    const compensationModel =
      typeof req.query.compensationModel === 'string' ? req.query.compensationModel.trim() : '';
    const experienceLevel =
      typeof req.query.experienceLevel === 'string' ? req.query.experienceLevel.trim() : '';
    const minPayRaw = typeof req.query.minPay === 'string' ? Number(req.query.minPay) : NaN;
    const maxPayRaw = typeof req.query.maxPay === 'string' ? Number(req.query.maxPay) : NaN;

    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize || 12) || 12));

    const sourceCatalog = persistentOpportunities;
    const publishedOnly = sourceCatalog.filter((item) => item.publicationStatus === 'published');

    const filtered = publishedOnly.filter((item) => {
      if (q) {
        const haystack = [
          item.title,
          item.category,
          item.description,
          ...item.requiredSkills,
          ...item.expertiseAreas,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (category && item.category !== category) return false;
      if (expertise) {
        const hasExpertise =
          item.expertiseAreas.some((e) => e.toLowerCase().includes(expertise)) ||
          item.requiredSkills.some((s) => s.toLowerCase().includes(expertise));
        if (!hasExpertise) return false;
      }
      if (remoteOnly && !item.isRemote) return false;
      if (country) {
        const matchesCountry = item.eligibleCountries.some((c) => c.toLowerCase().includes(country));
        if (!matchesCountry) return false;
      }
      if (compensationModel && item.compensationModel !== compensationModel) return false;
      if (experienceLevel && item.experienceLevel !== experienceLevel) return false;
      if (!Number.isNaN(minPayRaw)) {
        const ceiling = item.compensationMax ?? item.compensationMin;
        if (ceiling === null || ceiling < minPayRaw) return false;
      }
      if (!Number.isNaN(maxPayRaw)) {
        const floor = item.compensationMin ?? item.compensationMax;
        if (floor === null || floor > maxPayRaw) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    const availableCategories = Array.from(new Set(publishedOnly.map((o) => o.category))).sort();
    const availableExpertise = Array.from(new Set(publishedOnly.flatMap((o) => o.expertiseAreas))).sort();
    const availableCountries = Array.from(new Set(publishedOnly.flatMap((o) => o.eligibleCountries))).sort();

    res.json({
      items,
      total,
      page,
      pageSize,
      totalPages,
      availableCategories,
      availableExpertise,
      availableCountries,
    });
  });

  app.get('/api/opportunities/:slug', async (req, res) => {
    const slug = (req.params.slug || '').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug) || slug.length > 160) {
      res.status(400).json({ error: 'Invalid opportunity slug.' });
      return;
    }

    let match: Opportunity | undefined;
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from('opportunities')
        .select('*')
        .eq('slug', slug)
        .eq('publication_status', 'published')
        .eq('is_synthetic', false)
        .maybeSingle();
      if (!error && data) match = mapOpportunityRow(data as Record<string, unknown>);
    }
    if (!match) {
      res.status(404).json({ error: 'Opportunity not found.' });
      return;
    }
    res.json(match);
  });

  app.post('/api/contact', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const organizationName =
      typeof body?.organizationName === 'string' ? body.organizationName.trim() : '';
    const topic = typeof body?.topic === 'string' ? body.topic.trim() : 'general';
    const country = typeof body?.country === 'string' ? body.country.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({ error: 'Please provide a valid full name (2-120 characters).' });
      return;
    }
    if (!EMAIL_REGEX.test(email) || email.length > 254) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (country.length < 2 || country.length > 100) {
      res.status(400).json({ error: 'Please provide your country or region.' });
      return;
    }
    if (message.length < 15 || message.length > 4000) {
      res.status(400).json({ error: 'Message must be between 15 and 4,000 characters.' });
      return;
    }

    const allowedTopics = new Set([
      'company_project',
      'enterprise_evaluation',
      'contributor_support',
      'verification_privacy',
      'general',
    ]);
    const safeTopic = allowedTopics.has(topic) ? topic : 'general';

    if (!isSupabaseConfigured()) {
      res.status(503).json({ error: 'Contact submission storage is not configured.' });
      return;
    }

    // Shared atomic per-IP rate limiting (database-backed).
    const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
    let rateResult: { allowed: boolean; count: number };
    try {
      rateResult = await consumeContactRateLimit(ip);
    } catch {
      res.status(503).json({ error: 'Contact submission storage is not available.' });
      return;
    }
    if (!rateResult.allowed) {
      res.status(429).json({ error: 'Too many enquiries from this address. Please try again later.' });
      return;
    }

    try {
      const { referenceId, receivedAt } = await createContactSubmission({
        fullName,
        email,
        organizationName: organizationName.slice(0, 160),
        topic: safeTopic,
        country,
        message,
      });

      // Best-effort transactional email notifications. Safe failure: a delivery
      // problem never blocks or fails the recorded submission.
      const emailDelivery: {
        configured: boolean;
        acknowledgement: string;
        adminNotification: string;
        adminRecipients: number;
      } = {
        configured: isEmailConfigured(),
        acknowledgement: isEmailConfigured() ? 'not_attempted' : 'not_configured',
        adminNotification: isEmailConfigured() ? 'not_attempted' : 'not_configured',
        adminRecipients: 0,
      };

      if (isEmailConfigured()) {
        // Acknowledgement to the submitter.
        try {
          const ackContent = supportAcknowledgementEmail({ referenceId, topic: safeTopic });
          const ackResult = await sendEmail({
            to: email,
            subject: ackContent.subject,
            html: ackContent.html,
            text: ackContent.text,
            idempotencyKey: `contact-ack:${referenceId}`,
          });
          emailDelivery.acknowledgement = ackResult.status;
        } catch (ackError) {
          console.error('Contact acknowledgement email failed:', ackError instanceof Error ? ackError.message : 'unknown error');
          emailDelivery.acknowledgement = 'provider_error';
        }

        // Notification to configured OppSift support/administration recipients.
        const adminRecipients = await resolveContactNotificationRecipients();
        emailDelivery.adminRecipients = adminRecipients.length;
        if (adminRecipients.length === 0) {
          emailDelivery.adminNotification = 'no_recipient_configured';
        } else {
          const adminContent = contactAdminNotificationEmail({
            referenceId,
            fullName,
            email,
            organizationName: organizationName.slice(0, 160),
            topic: safeTopic,
            country,
            message,
          });
          let anySent = false;
          let lastStatus = 'not_attempted';
          for (const recipient of adminRecipients) {
            try {
              const result = await sendEmail({
                to: recipient,
                subject: adminContent.subject,
                html: adminContent.html,
                text: adminContent.text,
                idempotencyKey: `contact-admin:${referenceId}:${recipient}`,
              });
              lastStatus = result.status;
              if (result.ok) anySent = true;
            } catch (adminError) {
              console.error('Contact admin notification email failed:', adminError instanceof Error ? adminError.message : 'unknown error');
              lastStatus = 'provider_error';
            }
          }
          emailDelivery.adminNotification = anySent ? 'accepted' : lastStatus;
        }
      }

      res.status(201).json({
        referenceId,
        receivedAt,
        message: isEmailConfigured()
          ? 'Your enquiry has been recorded. A confirmation email has been sent to the address you provided.'
          : 'Your enquiry has been recorded. An OppSift representative will follow up using the email address provided.',
        emailDelivery,
      });
    } catch {
      res.status(500).json({ error: 'Unable to record your enquiry right now. Please try again later.' });
    }
  });

  // Foundation-only webhook endpoints. Real providers are disabled until configured.
  const paymentWebhookSeen = new Set<string>();
  const identityWebhookSeen = new Set<string>();

  function verifyHmac(rawBody: string, signature: string, secret: string): boolean {
    if (!secret || !signature) return false;
    try {
      const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      const provided = signature.replace(/^sha256=/i, '').trim().toLowerCase();
      if (expected.length !== provided.length) return false;
      return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
    } catch {
      return false;
    }
  }

  app.post('/api/webhooks/payments', (req, res) => {
    const secret = (process.env.PAYOUT_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      res.status(503).json({ ok: false, error: { code: 'payment_provider_unconfigured', message: 'Payment webhook is disabled until a provider is configured.' } });
      return;
    }
    const rawBody = typeof (req as any).rawBody === 'string' ? (req as any).rawBody : JSON.stringify(req.body || {});
    const signature = String(req.headers['x-webhook-signature'] || req.headers['stripe-signature'] || '');
    if (!verifyHmac(rawBody, signature, secret)) {
      res.status(401).json({ ok: false, error: { code: 'invalid_signature', message: 'Webhook signature verification failed.' } });
      return;
    }
    const idempotencyKey = String((req.body as any)?.id || (req.body as any)?.eventId || req.headers['idempotency-key'] || '');
    if (idempotencyKey && paymentWebhookSeen.has(idempotencyKey)) {
      res.status(200).json({ ok: true, duplicate: true });
      return;
    }
    if (idempotencyKey) paymentWebhookSeen.add(idempotencyKey);
    res.status(200).json({ ok: true, received: true });
  });

  app.post('/api/webhooks/identity', (req, res) => {
    const secret = (process.env.IDENTITY_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      res.status(503).json({ ok: false, error: { code: 'identity_provider_unconfigured', message: 'External identity webhook is disabled until a provider is configured.' } });
      return;
    }
    const rawBody = typeof (req as any).rawBody === 'string' ? (req as any).rawBody : JSON.stringify(req.body || {});
    const signature = String(req.headers['x-webhook-signature'] || '');
    if (!verifyHmac(rawBody, signature, secret)) {
      res.status(401).json({ ok: false, error: { code: 'invalid_signature', message: 'Webhook signature verification failed.' } });
      return;
    }
    const idempotencyKey = String((req.body as any)?.providerCaseId || req.headers['idempotency-key'] || '');
    if (idempotencyKey && identityWebhookSeen.has(idempotencyKey)) {
      res.status(200).json({ ok: true, duplicate: true });
      return;
    }
    if (idempotencyKey) identityWebhookSeen.add(idempotencyKey);
    res.status(200).json({ ok: true, received: true });
  });

  app.get('/api/verification/architecture', (_req, res) => {
    const providerName = process.env.IDENTITY_VERIFICATION_PROVIDER || 'oppsift_first_party';
    const configured = Boolean(process.env.IDENTITY_VERIFICATION_API_KEY);
    res.json({
      identityVerification: {
        providerName,
        configured,
        externalEnabled: false,
        supportedDocumentTypes: ['passport', 'national_id', 'drivers_license'],
        requiresServerSession: true,
        storesRawDocumentsInFirestore: false,
      },
      linkedinVerification: {
        mode: 'profile_url_review',
        oauthLoginSupported: false,
        automatedScrapingEnabled: false,
      },
    });
  });

  app.post('/api/verification/linkedin/validate-url', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const profileUrl = typeof body?.profileUrl === 'string' ? body.profileUrl.trim() : '';
    const ownershipConfirmed = body?.ownershipConfirmed === true;
    const reviewConsentAccepted = body?.reviewConsentAccepted === true;

    if (!ownershipConfirmed || !reviewConsentAccepted) {
      res.status(400).json({ error: 'Ownership confirmation and verification review consent are required.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(profileUrl);
    } catch {
      res.status(400).json({ error: 'Invalid URL format.' });
      return;
    }

    if (
      parsed.protocol !== 'https:' ||
      (parsed.hostname !== 'linkedin.com' && parsed.hostname !== 'www.linkedin.com')
    ) {
      res.status(400).json({ error: 'URL must use https://www.linkedin.com/in/.' });
      return;
    }

    const normalizedUrl = `https://www.linkedin.com${parsed.pathname.replace(/\/+$/, '')}`;
    if (!LINKEDIN_URL_REGEX.test(normalizedUrl)) {
      res.status(400).json({ error: 'Please provide a valid public LinkedIn /in/ profile URL.' });
      return;
    }

    res.json({ valid: true, normalizedUrl, statusOnSubmit: 'pending_review' });
  });

  app.get('/sitemap.xml', async (req, res) => {
    const baseUrl =
      getPublicAppUrl() || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const staticPaths = [
      '/',
      '/platform',
      '/product-tour',
      '/product-tour/contributor',
      '/product-tour/company',
      '/product-tour/assessment',
      '/product-tour/quality',
      '/trust',
      '/trust/quality',
      '/trust/security',
      '/trust/data-handling',
      '/trust/responsible-work',
      '/trust/verification',
      '/trust/contributor-standards',
      '/trust/company-standards',
      '/trust/appeals',
      '/how-it-works',
      '/solutions',
      '/solutions/ai-training',
      '/solutions/model-evaluation',
      '/solutions/rlhf',
      '/solutions/data-annotation',
      '/solutions/expert-review',
      '/solutions/multimodal-data',
      '/solutions/domain-expertise',
      '/request-pilot',
      '/for-companies',
      '/for-contributors',
      '/opportunities',
      '/resources',
      '/resources/ai-training',
      '/resources/contributor-guides',
      '/resources/company-guides',
      '/resources/quality',
      '/resources/faq',
      '/resources/glossary',
      '/about',
      '/about/company',
      '/about/mission',
      '/about/approach',
      '/partners',
      '/investors',
      '/contact',
      '/privacy',
      '/terms',
    ];
    const sharedOppPaths = sharedCatalog
      .filter((o) => o.publicationStatus === 'published')
      .map((o) => `/opportunities/${o.slug}`);

    // Include real published opportunities from Supabase in production.
    let supabaseOppPaths: string[] = [];
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from('opportunities')
        .select('slug')
        .eq('publication_status', 'published')
        .eq('is_synthetic', false);
      if (!error && Array.isArray(data)) {
        supabaseOppPaths = data
          .map((row) => (typeof row?.slug === 'string' ? row.slug.trim() : ''))
          .filter(Boolean)
          .map((slug) => `/opportunities/${slug}`);
      }
    }
    const dynamicOppPaths = Array.from(new Set([...sharedOppPaths, ...supabaseOppPaths]));

    const urls = [...staticPaths, ...dynamicOppPaths]
      .map((p) => `<url><loc>${baseUrl.replace(/\/$/, '')}${p}</loc></url>`)
      .join('');

    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    );
  });

  return { app, apiErrorHandler };
}
