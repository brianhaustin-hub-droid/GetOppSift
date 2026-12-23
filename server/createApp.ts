import express from 'express';
import { createApiV1Router } from './api/v1/router';
import { apiErrorHandler, corsPolicyMiddleware, requestContextMiddleware } from './middleware/security';
import { jsonBodyParser } from './middleware/jsonBody';
import { getPart5CommercialStore } from './repositories/part5CommercialStore';
import { getSupabaseConfigStatus } from './config/supabase';
import { getPublicAppUrl, isPreviewAuthEnabled } from './env';
import { Opportunity } from '../src/types/opportunity';
import { getSupabaseAdminClient } from './config/supabase';
import { mapOpportunityRow } from './repositories/supabasePlatformRepository';
import { getPublicDemonstrations } from './repositories/supabasePart5Repository';
import { createContactSubmission } from './repositories/supabaseContactRepository';
import { consumeContactRateLimit } from './repositories/supabaseRateLimitRepository';
import { isSupabaseConfigured } from './config/supabase';
import { isEmailConfigured } from './config/email';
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

export function createOppSiftBaseApp(sharedCatalog: Opportunity[] = []) {
  const app = express();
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
      storageConfigured: isStorageConfigured(),
      identityEvidenceConfigured: encryptionAvailable() && isStorageConfigured(),
    });
  });

  // Public synthetic demonstrations (strictly excludes any private admin/CRM/financial data)
  app.get('/api/demonstrations', async (_req, res) => {
    let syntheticPilot: Record<string, unknown> | null = null;
    let deliverables: unknown[] | null = null;
    try {
      const persistent = getSupabaseAdminClient() ? await getPublicDemonstrations() : null;
      if (persistent) {
        const p = persistent.syntheticPilot;
        syntheticPilot = {
          id: p.id,
          bannerLabel: p.bannerLabel,
          title: p.title,
          useCaseCategory: p.useCaseCategory,
          modality: p.modality,
          targetTaskCount: p.targetTaskCount,
          completedTaskCount: p.completedTaskCount,
          qaMode: p.qaMode,
          reviewerAgreementPct: p.reviewerAgreementPct,
          revisionCount: p.revisionCount,
          deliverableFormat: p.deliverableFormat,
          closeoutSummary: p.closeoutSummary,
        };
        deliverables = persistent.deliverables;
      }
    } catch {
      // Fall back to the built-in synthetic demonstration catalogue.
    }
    if (!syntheticPilot || !deliverables) {
      const part5 = getPart5CommercialStore();
      const fallbackPilot = part5.managedPilots.find((p) => p.isSyntheticDemo) || null;
      syntheticPilot = fallbackPilot
        ? {
            id: fallbackPilot.id,
            bannerLabel: fallbackPilot.bannerLabel,
            title: fallbackPilot.title,
            useCaseCategory: fallbackPilot.useCaseCategory,
            modality: fallbackPilot.modality,
            targetTaskCount: fallbackPilot.targetTaskCount,
            completedTaskCount: fallbackPilot.completedTaskCount,
            qaMode: fallbackPilot.qaMode,
            reviewerAgreementPct: fallbackPilot.reviewerAgreementPct,
            revisionCount: fallbackPilot.revisionCount,
            deliverableFormat: fallbackPilot.deliverableFormat,
            closeoutSummary: fallbackPilot.closeoutSummary,
          }
        : null;
      deliverables = part5.sampleDeliverables;
    }
    res.json({
      ok: true,
      banner: 'OPPSIFT DEMONSTRATION MATERIAL — SYNTHETIC DATA',
      syntheticPilot,
      deliverables,
    });
  });

  app.get('/api/opportunities', async (req, res) => {
    let persistentOpportunities: Opportunity[] = [];
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from('opportunities')
        .select('*')
        .eq('publication_status', 'published');
      if (!error && data && data.length > 0) {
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

    const sourceCatalog = persistentOpportunities.length > 0 ? persistentOpportunities : sharedCatalog;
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
        .maybeSingle();
      if (!error && data) match = mapOpportunityRow(data as Record<string, unknown>);
    }
    if (!match) {
      match = sharedCatalog.find((item) => item.slug === slug && item.publicationStatus === 'published');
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
      res.status(201).json({
        referenceId,
        receivedAt,
        message:
          'Your enquiry has been recorded. An OppSift representative will follow up using the email address provided. (No automated email has been sent.)',
      });
    } catch {
      res.status(500).json({ error: 'Unable to record your enquiry right now. Please try again later.' });
    }
  });

  app.get('/api/verification/architecture', (_req, res) => {
    const providerName = process.env.IDENTITY_VERIFICATION_PROVIDER || 'oppsift_first_party';
    const configured = Boolean(process.env.IDENTITY_VERIFICATION_API_KEY);
    res.json({
      identityVerification: {
        providerName,
        configured,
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

  app.get('/sitemap.xml', (req, res) => {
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
      '/demonstrations',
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
    const dynamicOppPaths = sharedCatalog
      .filter((o) => o.publicationStatus === 'published')
      .map((o) => `/opportunities/${o.slug}`);

    const urls = [...staticPaths, ...dynamicOppPaths]
      .map((p) => `<url><loc>${baseUrl.replace(/\/$/, '')}${p}</loc></url>`)
      .join('');

    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    );
  });

  return { app, apiErrorHandler };
}
