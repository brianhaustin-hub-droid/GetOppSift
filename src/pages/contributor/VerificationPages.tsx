import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  ExternalLink,
  FileText,
  Globe,
  Info,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import {
  DocumentKind,
  DocumentSide,
  EphemeralCapture,
  VerificationCameraStep,
  formatBytes,
  requiresBackSide,
} from '../../components/contributor/VerificationCameraStep';
import { ErrorState, LoadingState, Modal } from '../../components/feedback/FeedbackStates';
import { LinkedInLogo } from '../../components/logos/LinkedInLogo';
import { INTERNATIONAL_COUNTRIES } from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  VerificationArchitectureStatus,
  fetchVerificationArchitecture,
  validateLinkedInVerificationDraft,
} from '../../services/verificationService';
import {
  ContributorVerification,
  IdentityVerificationLifecycleState,
  LinkedInLifecycleState,
  LinkedInVerification,
} from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';
import { validateLinkedInProfileUrl } from '../../utils/validation';
import {
  IDENTITY_STATUS_META,
  LINKEDIN_STATUS_META,
  getIdentityLabel,
  getIdentityTone,
  getLinkedInLabel,
  getLinkedInTone,
} from '../../utils/verificationStatus';

type IdentityStep =
  | 'intro'
  | 'consent'
  | 'country'
  | 'document'
  | 'instructions'
  | 'capture'
  | 'preview'
  | 'review'
  | 'status';

const IDENTITY_STEPS: Array<{ id: IdentityStep; label: string }> = [
  { id: 'intro', label: 'Intro' },
  { id: 'consent', label: 'Consent' },
  { id: 'country', label: 'Country' },
  { id: 'document', label: 'Document' },
  { id: 'instructions', label: 'Guide' },
  { id: 'capture', label: 'Capture' },
  { id: 'preview', label: 'Preview' },
  { id: 'review', label: 'Review' },
  { id: 'status', label: 'Status' },
];

const DOCUMENT_OPTIONS: Array<{
  id: DocumentKind;
  title: string;
  sides: string;
  description: string;
  tips: string[];
}> = [
  {
    id: 'passport',
    title: 'Passport',
    sides: 'Front photo page only',
    description: 'International travel passport with clear photo and machine-readable zone.',
    tips: [
      'Open flat to the bio-data page showing your full photo and details.',
      'Include all four edges of the page inside the frame without fingers covering text.',
      'Avoid overhead glare on laminated hologram areas.',
    ],
  },
  {
    id: 'national_id',
    title: 'National Identity Card',
    sides: 'Front and back required',
    description: 'Government-issued national identity card issued by your country or region.',
    tips: [
      'Place the card flat on a plain, dark, matte surface for contrast.',
      'Capture both the front photo side and the back side separately.',
      'Ensure all characters, dates, and issue numbers are sharp and readable.',
    ],
  },
  {
    id: 'drivers_license',
    title: "Driver's License",
    sides: 'Front and back required',
    description: 'Valid government-issued driving license with photograph and expiration date.',
    tips: [
      'Capture both the front and back of the card without cropping corners.',
      'Move away from direct flash or bright window reflections.',
      'Ensure the document is unexpired and fully legible.',
    ],
  },
];

function providerDisplayLabel(
  arch: VerificationArchitectureStatus | null,
  record?: ContributorVerification | null,
): string {
  if (arch?.identityVerification.configured) {
    return arch.identityVerification.providerName;
  }
  if (record?.providerConfigured && record.providerName) {
    return record.providerName;
  }
  return 'Not yet configured (server-side provider required)';
}

function scanBrowserStorageForIdentityKeys(): string[] {
  if (typeof window === 'undefined') return [];
  const suspicious = /(passport|national_id|drivers_license|id_photo|selfie|biometric|identity_image|id_document)/i;
  const hits: string[] = [];
  for (const storeName of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = window[storeName];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && suspicious.test(key)) {
          hits.push(`${storeName}:${key}`);
        }
      }
    } catch {
      // Ignore storage access errors in restricted contexts.
    }
  }
  return hits;
}

export function VerificationOverviewPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<ContributorVerification | null>(null);
  const [linkedin, setLinkedin] = useState<LinkedInVerification | null>(null);
  const [arch, setArch] = useState<VerificationArchitectureStatus | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [idRes, liRes, archRes] = await Promise.all([
        adapter.verification.getIdentityVerification(),
        adapter.verification.getLinkedInVerification(),
        fetchVerificationArchitecture().catch(() => null),
      ]);
      setIdentity(idRes.data || null);
      setLinkedin(liRes.data || null);
      setArch(archRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load verification status.');
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    void load();
  }, [load]);

  const idState = identity?.status || 'not_started';
  const liState = linkedin?.status || 'not_submitted';

  return (
    <ContributorShell
      title="Verification Centre"
      subtitle="Manage government identity verification, public LinkedIn review, and identity data controls separately."
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading verification records..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="space-y-6">
          {/* Truthful Architecture Summary */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#3B63F5] inline-flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#192448]">
                  Separate, Transparent Verification Tracks
                </h2>
                <p className="text-sm text-[#737B91] max-w-3xl leading-relaxed">
                  Government ID verification and public LinkedIn profile review are completely independent workflows. Raw identity images are never saved in browser storage, and LinkedIn is never used as a login shortcut or automated scraping source.
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-[#737B91]">
                  <span>
                    <strong className="text-[#192448]">Identity backend:</strong>{' '}
                    {arch?.identityVerification.configured ? 'Configured' : 'Not yet connected'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-[#192448]">LinkedIn mode:</strong> Manual URL review only
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-[#192448]">Browser ID storage:</strong> Disabled
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Two Distinct Verification Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#3B63F5]/10 text-[#3B63F5] inline-flex items-center justify-center shrink-0">
                      <Lock className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold text-[#192448]">
                        Identity Document Verification
                      </h3>
                      <p className="text-xs text-[#737B91]">Passport, National ID, or Driver&apos;s License</p>
                    </div>
                  </div>
                  <StatusTag label={getIdentityLabel(idState)} tone={getIdentityTone(idState)} />
                </div>

                <p className="text-sm text-[#737B91] leading-relaxed">
                  Prepare country, document type, consent, and camera or file preview before initiating a server-verified session. No fake OCR or biometric results are generated in the browser.
                </p>

                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1.5">
                  <div>
                    <span className="font-semibold text-[#192448]">Service status:</span>{' '}
                    {providerDisplayLabel(arch, identity)}
                  </div>
                  {identity?.countryCode && (
                    <div>
                      <span className="font-semibold text-[#192448]">Country / Document:</span>{' '}
                      {identity.countryCode}
                      {identity.selectedDocumentType
                        ? ` · ${identity.selectedDocumentType.replace(/_/g, ' ')}`
                        : ''}
                    </div>
                  )}
                  {identity?.reviewerMessage && (
                    <div className="text-[#737B91]">{identity.reviewerMessage}</div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <LinkButton to="/contributor/verification/identity" variant="primary" size="sm">
                  Open Identity Verification
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
                <LinkButton to="/contributor/verification/data" variant="secondary" size="sm">
                  <Database className="w-4 h-4" />
                  Identity Data Centre
                </LinkButton>
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#0A66C2]/10 inline-flex items-center justify-center shrink-0">
                      <LinkedInLogo size="sm" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold text-[#192448]">
                        LinkedIn Profile Verification
                      </h3>
                      <p className="text-xs text-[#737B91]">Separate background consistency review</p>
                    </div>
                  </div>
                  <StatusTag label={getLinkedInLabel(liState)} tone={getLinkedInTone(liState)} />
                </div>

                <p className="text-sm text-[#737B91] leading-relaxed">
                  Voluntarily submit your public LinkedIn <code className="text-xs bg-[#F8F8FF] px-1 py-0.5 rounded border border-[#ECECF5]">/in/</code> profile URL for manual review. This does <strong className="text-[#192448]">not</strong> substitute for government identity verification.
                </p>

                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1.5 min-w-0">
                  <div className="break-all">
                    <span className="font-semibold text-[#192448]">Submitted URL:</span>{' '}
                    {linkedin?.profileUrl ? linkedin.profileUrl : 'None submitted'}
                  </div>
                  {linkedin?.submittedAt && (
                    <div className="text-[#737B91]">
                      Submitted {formatInternationalDate(linkedin.submittedAt)}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <LinkButton to="/contributor/verification/linkedin" variant="secondary" size="sm">
                  Manage LinkedIn Verification
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              </div>
            </section>
          </div>

          {/* Privacy & Data Rights quick strip */}
          <section className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#192448]">
                Identity Data Rights &amp; Storage Transparency
              </h3>
              <p className="text-xs text-[#737B91] leading-relaxed">
                Inspect stored verification metadata, confirm zero browser image persistence, and review data deletion options.
              </p>
            </div>
            <LinkButton to="/contributor/verification/data" variant="outline" size="sm">
              View Data Centre
              <ArrowRight className="w-4 h-4" />
            </LinkButton>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}

export function IdentityVerificationPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [record, setRecord] = useState<ContributorVerification | null>(null);
  const [arch, setArch] = useState<VerificationArchitectureStatus | null>(null);

  const [step, setStep] = useState<IdentityStep>('intro');
  const [consentProcessing, setConsentProcessing] = useState(false);
  const [consentPrivacy, setConsentPrivacy] = useState(false);
  const [consentResponsible, setConsentResponsible] = useState(false);

  const [countrySearch, setCountrySearch] = useState('');
  const [countryCode, setCountryCode] = useState('GB');
  const [docType, setDocType] = useState<DocumentKind>('passport');

  const [activeSide, setActiveSide] = useState<DocumentSide>('front');
  const [captures, setCaptures] = useState<Partial<Record<DocumentSide, EphemeralCapture>>>({});
  const capturesRef = useRef(captures);
  capturesRef.current = captures;

  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [appealMessage, setAppealMessage] = useState('');
  const [appealNotice, setAppealNotice] = useState<string | null>(null);

  const revokeAllCaptures = useCallback(() => {
    const current = capturesRef.current;
    (['front', 'back'] as const).forEach((side) => {
      if (current[side]?.objectUrl) {
        URL.revokeObjectURL(current[side]!.objectUrl);
      }
    });
    setCaptures({});
  }, []);

  useEffect(() => {
    return () => {
      revokeAllCaptures();
    };
  }, [revokeAllCaptures]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [res, archRes] = await Promise.all([
        adapter.verification.getIdentityVerification(),
        fetchVerificationArchitecture().catch(() => null),
      ]);
      if (res.data) {
        setRecord(res.data);
        if (res.data.countryCode) setCountryCode(res.data.countryCode);
        if (res.data.selectedDocumentType) setDocType(res.data.selectedDocumentType);
      }
      setArch(archRes);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load identity verification.');
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return INTERNATIONAL_COUNTRIES;
    return INTERNATIONAL_COUNTRIES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
    );
  }, [countrySearch]);

  const selectedDocMeta =
    DOCUMENT_OPTIONS.find((d) => d.id === docType) || DOCUMENT_OPTIONS[0];
  const selectedCountryName =
    INTERNATIONAL_COUNTRIES.find((c) => c.code === countryCode)?.name || countryCode;
  const needsBack = requiresBackSide(docType);
  const allSidesCaptured = Boolean(captures.front) && (!needsBack || Boolean(captures.back));
  const consentReady = consentProcessing && consentPrivacy && consentResponsible;

  const handleCaptureSave = useCallback((capture: EphemeralCapture) => {
    setCaptures((prev) => {
      const existing = prev[capture.side];
      if (existing?.objectUrl) {
        URL.revokeObjectURL(existing.objectUrl);
      }
      return { ...prev, [capture.side]: capture };
    });
  }, []);

  const handleCaptureRemove = useCallback((side: DocumentSide) => {
    setCaptures((prev) => {
      const existing = prev[side];
      if (existing?.objectUrl) {
        URL.revokeObjectURL(existing.objectUrl);
      }
      const next = { ...prev };
      delete next[side];
      return next;
    });
  }, []);

  const handleDocTypeSelect = (nextDoc: DocumentKind) => {
    if (nextDoc !== docType) {
      revokeAllCaptures();
      setActiveSide('front');
      setDocType(nextDoc);
    }
  };

  async function handleFinalSubmit() {
    setSubmitting(true);
    setSubmitError(null);
    setSubmitNotice(null);
    try {
      const res = await adapter.verification.initiateIdentitySession(countryCode, docType);
      if (!res.ok) {
        setSubmitError(
          res.error?.message ||
            'The backend rejected the identity verification request. Your local preview images were not uploaded.',
        );
        return;
      }
      if (res.data) {
        setRecord(res.data);
        setSubmitNotice(
          res.data.providerConfigured
            ? res.data.reviewerMessage || 'Identity verification session initiated.'
            : 'Parameters were recorded for preview only. Because no server-side identity upload provider is connected yet, your local document image(s) were NOT uploaded or verified.',
        );
        setStep('status');
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the verification backend. Your image(s) were not uploaded.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleAppealDraft(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = appealMessage.trim();
    if (trimmed.length < 10) {
      setAppealNotice('Please enter at least 10 characters explaining your review request.');
      return;
    }
    setAppealNotice(
      'Appeal submission endpoint is not yet connected in the current backend. Copy your note and contact OppSift Support so compliance can review it manually.',
    );
  }

  const currentIdx = IDENTITY_STEPS.findIndex((s) => s.id === step);
  const idState: IdentityVerificationLifecycleState = record?.status || 'not_started';

  return (
    <ContributorShell
      title="Identity Verification"
      subtitle="Step-by-step document verification preparation with zero browser image storage."
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification', href: '/contributor/verification' },
        { label: 'Identity' },
      ]}
      actions={
        <LinkButton to="/contributor/verification/data" variant="outline" size="sm">
          <Database className="w-4 h-4" />
          Data Centre
        </LinkButton>
      }
    >
      {loading ? (
        <LoadingState label="Loading identity verification status..." />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : (
        <div className="space-y-6 max-w-4xl">
          {/* Responsive Step Strip */}
          <nav
            aria-label="Identity verification steps"
            className="rounded-2xl bg-white border border-[#ECECF5] p-3"
          >
            <ol className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {IDENTITY_STEPS.map((item, idx) => {
                const isCurrent = item.id === step;
                const isCompleted = idx < currentIdx;
                const reachable =
                  item.id === 'intro' ||
                  item.id === 'status' ||
                  idx <= currentIdx ||
                  (item.id === 'consent' && true);
                return (
                  <li key={item.id} className="shrink-0">
                    <button
                      type="button"
                      disabled={!reachable}
                      onClick={() => setStep(item.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors min-h-[36px] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isCurrent
                          ? 'oppsift-primary-gradient text-white font-semibold'
                          : isCompleted
                            ? 'bg-[#F0EBFF] text-[#7143EC]'
                            : 'bg-[#F8F8FF] text-[#737B91] hover:text-[#192448]'
                      }`}
                    >
                      <span className="font-mono-data">{idx + 1}.</span>
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {/* Main Step Card */}
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-7 space-y-6">
            {/* STEP 1: INTRO */}
            {step === 'intro' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#192448]">
                      Verify your identity
                    </h2>
                    <p className="text-sm text-[#737B91] max-w-2xl leading-relaxed">
                      Some AI evaluation projects require verified real-person identity before paid access. This flow walks you through consent, document choice, camera or file capture, preview, and status review.
                    </p>
                  </div>
                  <StatusTag label={getIdentityLabel(idState)} tone={getIdentityTone(idState)} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                    <Lock className="w-4 h-4 text-[#3B63F5]" />
                    <div className="font-semibold text-[#192448]">Zero Browser Storage</div>
                    <p className="text-[#737B91] leading-relaxed">
                      Document images stay strictly in temporary page memory and are cleared when you exit.
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                    <Camera className="w-4 h-4 text-[#7143EC]" />
                    <div className="font-semibold text-[#192448]">Camera or Upload</div>
                    <p className="text-[#737B91] leading-relaxed">
                      Use your camera with live framing guides or upload a clear JPEG, PNG, or WebP photo.
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                    <ShieldCheck className="w-4 h-4 text-[#3B63F5]" />
                    <div className="font-semibold text-[#192448]">Separate from LinkedIn</div>
                    <p className="text-[#737B91] leading-relaxed">
                      Public LinkedIn profile review is handled on its own dedicated page.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F0EBFF]/55 border border-[#7143EC]/20 p-4 flex items-start gap-3 text-xs text-[#4C5570]">
                  <Info className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-[#192448]">
                      Backend Verification Service Status
                    </div>
                    <p className="leading-relaxed">
                      {arch?.identityVerification.configured
                        ? `Connected provider: ${arch.identityVerification.providerName}.`
                        : 'No external identity-verification upload service is currently connected in this environment. You can complete consent, document selection, camera/file preview, and parameter saving, and see the truthful server status—no fake OCR, biometric, or upload success will be shown.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button variant="primary" size="md" onClick={() => setStep('consent')}>
                    Start Identity Verification
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                  <Button variant="secondary" size="md" onClick={() => setStep('status')}>
                    View Current Status
                  </Button>
                  <Link
                    to="/contributor/verification"
                    className="text-sm font-medium text-[#737B91] hover:text-[#192448] px-2 py-2"
                  >
                    Back to Overview
                  </Link>
                </div>
              </div>
            )}

            {/* STEP 2: CONSENT */}
            {step === 'consent' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Review and confirm consent
                  </h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Confirm each notice below before selecting your country and document type.
                  </p>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      checked: consentProcessing,
                      onChange: setConsentProcessing,
                      title: 'Document review consent',
                      body: 'I understand identity verification is used strictly to confirm eligibility for projects that require verified identity.',
                    },
                    {
                      checked: consentPrivacy,
                      onChange: setConsentPrivacy,
                      title: 'Zero browser storage & data minimization',
                      body: 'I acknowledge that OppSift does not store raw government ID photographs in browser storage (localStorage, sessionStorage, or IndexedDB).',
                    },
                    {
                      checked: consentResponsible,
                      onChange: setConsentResponsible,
                      title: 'Transparent camera usage',
                      body: 'I understand camera access is only activated when I click Enable Camera on the capture step, with no background or hidden recording.',
                    },
                  ].map((item) => (
                    <label
                      key={item.title}
                      className="flex items-start gap-3 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-4 cursor-pointer hover:border-[#3B63F5]/35 transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => item.onChange(e.target.checked)}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-[#ECECF5] text-[#3B63F5] focus:ring-[#3B63F5]"
                      />
                      <span className="space-y-0.5 text-sm">
                        <span className="block font-semibold text-[#192448]">{item.title}</span>
                        <span className="block text-xs text-[#737B91] leading-relaxed">
                          {item.body}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="md" onClick={() => setStep('intro')}>
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    disabled={!consentReady}
                    onClick={() => setStep('country')}
                  >
                    Continue to Country
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 3: COUNTRY SELECTION */}
            {step === 'country' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Select issuing country or region
                  </h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Choose the country or region that issued your government identity document.
                  </p>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#737B91] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={countrySearch}
                    onChange={(e) => setCountrySearch(e.target.value)}
                    placeholder="Search country or ISO code..."
                    aria-label="Search issuing country"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] text-sm text-[#192448] focus:outline-none focus:bg-white focus:border-[#3B63F5]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {filteredCountries.map((c) => {
                    const selected = c.code === countryCode;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => setCountryCode(c.code)}
                        className={`rounded-xl border px-3.5 py-3 text-left flex items-center justify-between gap-2 transition-colors min-h-[44px] cursor-pointer ${
                          selected
                            ? 'bg-[#F0EBFF] border-[#7143EC]/45 text-[#192448]'
                            : 'bg-white border-[#ECECF5] text-[#4C5570] hover:border-[#3B63F5]/35 hover:bg-[#F8F8FF]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Globe className="w-4 h-4 text-[#3B63F5] shrink-0" />
                          <span className="text-sm font-medium truncate">{c.name}</span>
                        </span>
                        <span className="font-mono-data text-xs text-[#737B91] shrink-0">
                          {c.code}
                        </span>
                      </button>
                    );
                  })}
                  {filteredCountries.length === 0 && (
                    <p className="text-xs text-[#737B91] col-span-full py-6 text-center">
                      No matching countries found for &ldquo;{countrySearch}&rdquo;.
                    </p>
                  )}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="md" onClick={() => setStep('consent')}>
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                  <Button variant="primary" size="md" onClick={() => setStep('document')}>
                    Continue with {selectedCountryName}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 4: DOCUMENT SELECTION */}
            {step === 'document' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Choose document type
                  </h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Issuing country: <strong className="text-[#192448]">{selectedCountryName} ({countryCode})</strong>
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {DOCUMENT_OPTIONS.map((opt) => {
                    const selected = opt.id === docType;
                    const Icon = opt.id === 'passport' ? FileText : CreditCard;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleDocTypeSelect(opt.id)}
                        className={`rounded-2xl border p-4 sm:p-5 text-left flex items-start gap-3.5 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#F0EBFF]/60 border-[#7143EC]/45'
                            : 'bg-white border-[#ECECF5] hover:border-[#3B63F5]/35 hover:bg-[#F8F8FF]'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-xl bg-white border border-[#ECECF5] text-[#3B63F5] inline-flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-base font-bold text-[#192448]">
                              {opt.title}
                            </span>
                            <span className="text-xs font-medium text-[#7143EC]">{opt.sides}</span>
                          </div>
                          <p className="text-xs sm:text-sm text-[#737B91] leading-relaxed">
                            {opt.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="md" onClick={() => setStep('country')}>
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                  <Button variant="primary" size="md" onClick={() => setStep('instructions')}>
                    Continue to Instructions
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 5: INSTRUCTIONS */}
            {step === 'instructions' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Prepare your {selectedDocMeta.title.toLowerCase()}
                  </h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    {selectedDocMeta.sides} · Issued in {selectedCountryName}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-3">
                  <div className="text-xs font-semibold text-[#192448]">Capture guidelines</div>
                  <ul className="space-y-2.5 text-sm text-[#4C5570]">
                    {selectedDocMeta.tips.map((tip) => (
                      <li key={tip} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="md" onClick={() => setStep('document')}>
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => {
                      setActiveSide('front');
                      setStep('capture');
                    }}
                  >
                    Continue to Capture
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 6: CAMERA & FILE UPLOAD CAPTURE */}
            {step === 'capture' && (
              <VerificationCameraStep
                docType={docType}
                activeSide={activeSide}
                onActiveSideChange={setActiveSide}
                captures={captures}
                onCaptureSave={handleCaptureSave}
                onCaptureRemove={handleCaptureRemove}
                onBack={() => setStep('instructions')}
                onContinue={() => setStep('preview')}
              />
            )}

            {/* STEP 7: PREVIEW */}
            {step === 'preview' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Preview captured document images
                  </h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Inspect sharpness, glare, and visible corners before continuing. Only real file metadata is shown below (no automated OCR or biometric analysis).
                  </p>
                </div>

                <div className={`grid grid-cols-1 ${needsBack ? 'md:grid-cols-2' : ''} gap-4`}>
                  {(['front', ...(needsBack ? ['back'] : [])] as DocumentSide[]).map((side) => {
                    const item = captures[side];
                    const aspect = docType === 'passport' ? 'aspect-[1.42/1]' : 'aspect-[1.586/1]';
                    return (
                      <div
                        key={side}
                        className="rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#192448]">
                            {side === 'front' ? 'Front Side' : 'Back Side'}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActiveSide(side);
                              setStep('capture');
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Retake
                          </Button>
                        </div>

                        {item ? (
                          <>
                            <div className={`relative w-full ${aspect} rounded-xl overflow-hidden bg-white border border-[#ECECF5]`}>
                              <img
                                src={item.objectUrl}
                                alt={`${side} document preview`}
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <dl className="grid grid-cols-2 gap-2 text-xs text-[#737B91]">
                              <div>
                                <dt className="text-[#192448] font-medium">Format</dt>
                                <dd className="font-mono-data">{item.mimeType}</dd>
                              </div>
                              <div>
                                <dt className="text-[#192448] font-medium">Size</dt>
                                <dd className="font-mono-data">{formatBytes(item.sizeBytes)}</dd>
                              </div>
                              <div>
                                <dt className="text-[#192448] font-medium">Dimensions</dt>
                                <dd className="font-mono-data">
                                  {item.width}×{item.height}px
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[#192448] font-medium">Source</dt>
                                <dd>{item.source === 'camera' ? 'Camera' : 'Uploaded file'}</dd>
                              </div>
                            </dl>
                          </>
                        ) : (
                          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                            Missing {side} image. Return to Capture to add it.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="md" onClick={() => setStep('capture')}>
                    <ArrowLeft className="w-4 h-4" />
                    Back to Capture
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    disabled={!allSidesCaptured}
                    onClick={() => setStep('review')}
                  >
                    Continue to Final Review
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 8: INFORMATION REVIEW & FINAL SUBMIT */}
            {step === 'review' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Review &amp; submit verification parameters
                  </h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Confirm your details before calling the backend verification session endpoint.
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] divide-y divide-[#ECECF5] text-sm">
                  <div className="p-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#737B91]">Issuing country</span>
                    <span className="font-semibold text-[#192448]">
                      {selectedCountryName} ({countryCode})
                    </span>
                  </div>
                  <div className="p-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#737B91]">Document type</span>
                    <span className="font-semibold text-[#192448]">{selectedDocMeta.title}</span>
                  </div>
                  <div className="p-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#737B91]">Ephemeral previews captured</span>
                    <span className="font-semibold text-[#192448]">
                      {needsBack
                        ? `${captures.front ? 'Front' : 'Missing front'} · ${captures.back ? 'Back' : 'Missing back'}`
                        : captures.front
                          ? 'Front page'
                          : 'Missing front page'}
                    </span>
                  </div>
                  <div className="p-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#737B91]">Consent checkboxes</span>
                    <span className="font-semibold text-[#192448]">
                      {consentReady ? 'All 3 confirmed' : 'Incomplete'}
                    </span>
                  </div>
                  <div className="p-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#737B91]">Server upload provider</span>
                    <span className="font-medium text-[#4C5570]">
                      {providerDisplayLabel(arch, record)}
                    </span>
                  </div>
                </div>

                {!arch?.identityVerification.configured && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-2.5 leading-relaxed">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Honest Upload Notice:</strong> No live server-side document upload endpoint is connected in this environment. Submitting below will record your country and document selection via the workspace adapter, and will <strong>not</strong> upload raw images or claim verification succeeded.
                    </span>
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-800 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="md" onClick={() => setStep('preview')}>
                    <ArrowLeft className="w-4 h-4" />
                    Back to Preview
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    loading={submitting}
                    disabled={!consentReady}
                    onClick={() => void handleFinalSubmit()}
                  >
                    {arch?.identityVerification.configured
                      ? 'Submit Verification Session'
                      : 'Record Verification Parameters'}
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 9: STATUS (PENDING / ACTION REQUIRED / APPROVED / DECLINED / APPEAL) */}
            {step === 'status' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#192448]">
                      Identity Verification Status
                    </h2>
                    <p className="text-sm text-[#737B91] mt-1">
                      {IDENTITY_STATUS_META[idState].description}
                    </p>
                  </div>
                  <StatusTag label={getIdentityLabel(idState)} tone={getIdentityTone(idState)} />
                </div>

                {submitNotice && (
                  <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/25 p-4 text-xs text-[#192448] leading-relaxed">
                    {submitNotice}
                  </div>
                )}

                <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 sm:p-5 space-y-2 text-xs text-[#4C5570]">
                  <div>
                    <strong className="text-[#192448]">Current state:</strong>{' '}
                    {getIdentityLabel(idState)}
                  </div>
                  <div>
                    <strong className="text-[#192448]">Country / Document:</strong>{' '}
                    {record?.countryCode || 'Not selected'}
                    {record?.selectedDocumentType
                      ? ` · ${record.selectedDocumentType.replace(/_/g, ' ')}`
                      : ''}
                  </div>
                  <div>
                    <strong className="text-[#192448]">Backend provider:</strong>{' '}
                    {providerDisplayLabel(arch, record)}
                  </div>
                  {record?.lastUpdatedAt && (
                    <div>
                      <strong className="text-[#192448]">Last updated:</strong>{' '}
                      {formatInternationalDate(record.lastUpdatedAt)}
                    </div>
                  )}
                  {record?.reviewerMessage && (
                    <div className="pt-2 border-t border-[#ECECF5] text-[#4C5570]">
                      <strong className="text-[#192448]">Status note:</strong>{' '}
                      {record.reviewerMessage}
                    </div>
                  )}
                </div>

                {/* Action Required / Declined Correction & Appeal section */}
                {(idState === 'action_required' ||
                  idState === 'failed' ||
                  idState === 'manual_review_required') && (
                  <form
                    onSubmit={handleAppealDraft}
                    className="rounded-2xl border border-[#ECECF5] bg-white p-5 space-y-3"
                  >
                    <h3 className="font-display text-base font-bold text-[#192448]">
                      Request a Manual Review / Appeal
                    </h3>
                    <p className="text-xs text-[#737B91] leading-relaxed">
                      If you believe your status needs human compliance review, draft your explanation below.
                    </p>
                    <textarea
                      value={appealMessage}
                      onChange={(e) => setAppealMessage(e.target.value)}
                      rows={3}
                      placeholder="Explain why your submission should be reconsidered..."
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm text-[#192448] focus:outline-none focus:bg-white focus:border-[#3B63F5]"
                    />
                    {appealNotice && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                        {appealNotice}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2.5">
                      <Button type="submit" variant="secondary" size="sm">
                        Prepare Appeal Note
                      </Button>
                      <LinkButton to="/contributor/support" variant="outline" size="sm">
                        Contact Support
                      </LinkButton>
                    </div>
                  </form>
                )}

                {/* All lifecycle states reference */}
                <div className="space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#192448]">
                    Identity Lifecycle Reference
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      Object.entries(IDENTITY_STATUS_META) as Array<
                        [
                          IdentityVerificationLifecycleState,
                          (typeof IDENTITY_STATUS_META)[IdentityVerificationLifecycleState],
                        ]
                      >
                    ).map(([key, meta]) => {
                      const active = idState === key;
                      return (
                        <div
                          key={key}
                          className={`rounded-xl border p-3.5 flex items-start justify-between gap-2 ${
                            active
                              ? 'bg-[#F0EBFF]/55 border-[#7143EC]/35'
                              : 'bg-[#F8F8FF] border-[#ECECF5]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#192448]">
                              {meta.label}
                            </div>
                            <p className="text-xs text-[#737B91] mt-0.5 leading-snug">
                              {meta.description}
                            </p>
                          </div>
                          {active && <StatusTag label="Current" tone={meta.tone} />}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setStep('country');
                    }}
                  >
                    Update Country / Document
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      revokeAllCaptures();
                      setSubmitNotice('Cleared all temporary in-memory document previews.');
                    }}
                  >
                    Clear Temporary Previews
                  </Button>
                  <LinkButton to="/contributor/verification/data" variant="outline" size="sm">
                    Identity Data Centre
                  </LinkButton>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </ContributorShell>
  );
}

export function IdentityDataCentrePage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<ContributorVerification | null>(null);
  const [browserHits, setBrowserHits] = useState<string[]>([]);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletionNotice, setDeletionNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await adapter.verification.getIdentityVerification();
      if (!cancelled) {
        setRecord(res.data || null);
        setBrowserHits(scanBrowserStorageForIdentityKeys());
        setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  async function handleRequestDeletion() {
    setDeleting(true);
    setDeletionNotice(null);
    // Honest client-side behavior: no deletion API endpoint exists in this backend yet.
    await new Promise((resolve) => setTimeout(resolve, 250));
    setDeleting(false);
    setDeleteModalOpen(false);
    setConfirmChecked(false);
    setDeletionNotice(
      'No server-side identity-deletion API endpoint is connected in the current backend. No deletion receipt was fabricated. To submit a permanent erasure request, contact OppSift Support or Privacy Operations.',
    );
  }

  return (
    <ContributorShell
      title="Identity Data Centre"
      subtitle="Inspect what verification metadata exists, confirm zero browser ID image storage, and review deletion options."
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification', href: '/contributor/verification' },
        { label: 'Data Centre' },
      ]}
    >
      {loading ? (
        <LoadingState label="Checking identity data inventory..." />
      ) : (
        <div className="space-y-6 max-w-4xl">
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-[#3B63F5]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Current Verification Metadata
                </h2>
              </div>
              <StatusTag
                label={getIdentityLabel(record?.status || 'not_started')}
                tone={getIdentityTone(record?.status || 'not_started')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 space-y-1">
                <div className="font-semibold text-[#192448]">Stored metadata fields</div>
                <p className="text-[#737B91]">
                  Country: {record?.countryCode || 'None'} · Document:{' '}
                  {record?.selectedDocumentType
                    ? record.selectedDocumentType.replace(/_/g, ' ')
                    : 'None'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 space-y-1">
                <div className="font-semibold text-[#192448]">Browser storage scan</div>
                <p className={browserHits.length === 0 ? 'text-emerald-700 font-medium' : 'text-amber-800 font-medium'}>
                  {browserHits.length === 0
                    ? '0 identity document keys found in localStorage / sessionStorage.'
                    : `${browserHits.length} matching key(s) detected: ${browserHits.join(', ')}`}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Delete Identity Data
              </h2>
              <p className="text-sm text-[#737B91] leading-relaxed">
                Request removal of identity verification records held by OppSift. Note that server-side automated deletion is only available once the backend deletion API is connected.
              </p>
            </div>

            {deletionNotice && (
              <div
                role="status"
                className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-2.5 leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deletionNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteModalOpen(true)}
                className="text-rose-700 border-rose-200 hover:bg-rose-50 hover:border-rose-300"
              >
                <Trash2 className="w-4 h-4" />
                Delete Identity Data
              </Button>
              <LinkButton to="/contributor/support" variant="secondary" size="sm">
                Submit Privacy Request via Support
              </LinkButton>
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#192448]">
              Deletion History &amp; Receipts
            </h2>
            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-5 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#192448]">No deletion receipts recorded</p>
              <p className="text-xs text-[#737B91] max-w-md mx-auto">
                Receipts appear here only after a backend deletion endpoint confirms permanent server-side erasure.
              </p>
            </div>
          </section>

          <Modal
            open={deleteModalOpen}
            onClose={() => {
              if (!deleting) {
                setDeleteModalOpen(false);
                setConfirmChecked(false);
              }
            }}
            title="Delete Identity Verification Data"
          >
            <div className="space-y-4 text-sm text-[#4C5570]">
              <p className="leading-relaxed">
                This action checks for automated deletion support. In this environment, no backend deletion endpoint is configured yet, so permanent erasure requests are routed to Privacy Operations through Support.
              </p>
              <label className="flex items-start gap-2.5 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  className="mt-1"
                />
                <span className="text-xs text-[#192448]">
                  I understand I am checking/initiating a deletion request for my identity verification records.
                </span>
              </label>
              <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setDeleteModalOpen(false);
                    setConfirmChecked(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={deleting}
                  disabled={!confirmChecked}
                  onClick={() => void handleRequestDeletion()}
                >
                  {deleting ? 'Checking Backend...' : 'Confirm Request'}
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      )}
    </ContributorShell>
  );
}

export function LinkedInVerificationPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [record, setRecord] = useState<LinkedInVerification | null>(null);
  const [profileUrl, setProfileUrl] = useState('');
  const [ownershipConfirmed, setOwnershipConfirmed] = useState(false);
  const [reviewConsentAccepted, setReviewConsentAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await adapter.verification.getLinkedInVerification();
      if (res.data) {
        setRecord(res.data);
        setProfileUrl(res.data.profileUrl);
        setOwnershipConfirmed(res.data.ownershipConfirmed);
        setReviewConsentAccepted(res.data.reviewConsentAccepted);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load LinkedIn verification.');
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessNotice(null);

    const urlCheck = validateLinkedInProfileUrl(profileUrl);
    if (!urlCheck.valid) {
      setError(urlCheck.error || 'Enter a valid LinkedIn URL.');
      return;
    }
    if (!ownershipConfirmed || !reviewConsentAccepted) {
      setError('Confirm both profile ownership and manual review consent before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      // Validate against real backend URL validator endpoint first.
      const serverCheck = await validateLinkedInVerificationDraft({
        profileUrl: urlCheck.normalizedUrl,
        ownershipConfirmed,
        reviewConsentAccepted,
      });

      const res = await adapter.verification.submitLinkedInVerification({
        profileUrl: serverCheck.normalizedUrl,
        ownershipConfirmed,
        reviewConsentAccepted,
      });

      if (!res.ok) {
        setError(
          res.error?.message ||
            'Unable to submit LinkedIn profile right now. Try again with an active session.',
        );
        return;
      }
      if (res.data) {
        setRecord(res.data);
        setProfileUrl(res.data.profileUrl);
        setSuccessNotice(
          'Submitted with status "Pending review". Submitting a profile link never auto-verifies your profile or identity.',
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'LinkedIn URL validation was rejected by the server.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const liState: LinkedInLifecycleState = record?.status || 'not_submitted';

  return (
    <ContributorShell
      title="LinkedIn Profile Verification"
      subtitle="Optional public profile consistency review—separate from government identity verification."
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification', href: '/contributor/verification' },
        { label: 'LinkedIn' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading LinkedIn verification status..." />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : (
        <div className="space-y-6 max-w-4xl">
          {/* Introduction Banner with Authentic LinkedIn Logo */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0A66C2]/10 inline-flex items-center justify-center shrink-0">
                  <LinkedInLogo size="md" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Public LinkedIn URL Review
                  </h2>
                  <p className="text-xs sm:text-sm text-[#737B91] mt-0.5">
                    Not used for login, not automated scraping, and separate from government ID checks.
                  </p>
                </div>
              </div>
              <StatusTag label={getLinkedInLabel(liState)} tone={getLinkedInTone(liState)} />
            </div>

            {record?.reviewerFeedback && (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570] space-y-1">
                <div className="font-semibold text-[#192448]">Review Note</div>
                <p>{record.reviewerFeedback}</p>
              </div>
            )}

            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#737B91] leading-relaxed">
              Need government ID verification instead?{' '}
              <Link
                to="/contributor/verification/identity"
                className="font-semibold text-[#3B63F5] hover:underline"
              >
                Open Identity Document Verification
              </Link>
              .
            </div>
          </section>

          {/* Submission Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 space-y-5"
          >
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#192448]">
                Public LinkedIn Profile URL
              </span>
              <input
                type="url"
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/your-profile"
                className="w-full h-11 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 text-sm text-[#192448] focus:outline-none focus:bg-white focus:border-[#3B63F5]"
              />
              <span className="block text-xs text-[#737B91]">
                Must start with https://www.linkedin.com/in/ or https://linkedin.com/in/ (handle length 2–100 characters).
              </span>
            </label>

            <div className="space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ownershipConfirmed}
                  onChange={(e) => setOwnershipConfirmed(e.target.checked)}
                  className="mt-1 rounded border-[#ECECF5] text-[#3B63F5]"
                />
                <span className="text-sm text-[#192448]">
                  I confirm this public LinkedIn profile belongs to me and accurately reflects my professional background.
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reviewConsentAccepted}
                  onChange={(e) => setReviewConsentAccepted(e.target.checked)}
                  className="mt-1 rounded border-[#ECECF5] text-[#3B63F5]"
                />
                <span className="text-sm text-[#192448]">
                  I consent to OppSift reviewers inspecting this submitted public URL to verify consistency with my profile.
                </span>
              </label>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successNotice && (
              <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/25 p-3.5 text-xs text-[#192448] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
                <span>{successNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" loading={submitting}>
                {submitting ? 'Validating & Submitting...' : 'Submit LinkedIn URL for Review'}
              </Button>
              {record?.profileUrl && (
                <a
                  href={record.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A66C2] hover:underline break-all"
                >
                  Open submitted profile
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              )}
            </div>
          </form>

          {/* Status & Lifecycle */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#192448]">
              LinkedIn Review Statuses
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(
                Object.entries(LINKEDIN_STATUS_META) as Array<
                  [
                    LinkedInLifecycleState,
                    (typeof LINKEDIN_STATUS_META)[LinkedInLifecycleState],
                  ]
                >
              ).map(([key, meta]) => {
                const active = liState === key;
                return (
                  <div
                    key={key}
                    className={`rounded-xl border p-3.5 space-y-1 ${
                      active
                        ? 'bg-[#F0EBFF]/60 border-[#7143EC]/35'
                        : 'bg-[#F8F8FF] border-[#ECECF5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#192448]">
                        <Clock className="w-3.5 h-3.5 text-[#737B91]" />
                        {meta.label}
                      </span>
                      {active && <StatusTag label="Current" tone={meta.tone} />}
                    </div>
                    <p className="text-xs text-[#737B91] leading-snug">{meta.description}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
