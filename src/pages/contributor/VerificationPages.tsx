import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  History,
  Lock,
  MailCheck,
  ScanFace,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import {
  DocumentKind,
  EphemeralCapture,
  VerificationCameraStep,
  formatBytes,
  requiresBackSide,
} from '../../components/contributor/VerificationCameraStep';
import {
  VerificationProgressRing,
  VerificationStepper,
} from '../../components/contributor/VerificationStepper';
import { ErrorState, LoadingState, Modal } from '../../components/feedback/FeedbackStates';
import { LinkedInLogo } from '../../components/logos/LinkedInLogo';
import { INTERNATIONAL_COUNTRIES, countryFlag } from '../../data/contributorConstants';
import { useAuth } from '../../hooks/useAuth';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  VerificationArchitectureStatus,
  fetchVerificationArchitecture,
  validateLinkedInVerificationDraft,
} from '../../services/verificationService';
import {
  ContributorVerification,
  IdentityVerificationCase,
  IdentityVerificationLifecycleState,
  LinkedInVerification,
} from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';
import { validateLinkedInProfileUrl } from '../../utils/validation';
import {
  getIdentityLabel,
  getIdentityTone,
  getLinkedInLabel,
  getLinkedInTone,
} from '../../utils/verificationStatus';

type IdentityFlowStep =
  | 'intro'
  | 'document_select'
  | 'document_support'
  | 'capture_front'
  | 'capture_back'
  | 'preview'
  | 'details'
  | 'selfie_consent'
  | 'selfie_capture'
  | 'submit'
  | 'status';

interface RegistryProfile {
  profileId: string;
  country: string;
  category: string;
  mrzType?: string;
  ocrLanguages?: string[];
  nfc?: boolean;
  digitalSignature?: boolean;
  qrVerification?: boolean;
  supportLevel?: number;
  supportedChecks?: string[];
  unsupportedChecks?: string[];
  lastReviewed?: string;
}

interface RegistryCountry {
  code: string;
  name: string;
  supportLevel?: number;
}

interface IdentityDetailsDraft {
  fullName: string;
  documentNumber: string;
  dateOfBirth: string;
  issuingCountry: string;
  dateOfIssue: string;
  expiryDate: string;
}

const DOCUMENT_OPTIONS: Array<{
  id: DocumentKind;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'national_id',
    title: 'National identity card',
    subtitle: 'Government-issued national identity card',
  },
  {
    id: 'passport',
    title: 'Passport',
    subtitle: 'Current passport issued by the selected country',
  },
  {
    id: 'drivers_license',
    title: 'Driving licence',
    subtitle: 'Only where accepted by the live registry',
  },
];

function maskReference(id: string | null | undefined): string {
  if (!id) return 'No active case';
  if (id.length <= 8) return id;
  return `${id.slice(0, 4)}••••${id.slice(-4)}`;
}

function maskDocumentNumber(num: string): string {
  const clean = num.trim();
  if (!clean) return '';
  if (clean.length <= 4) return clean;
  return `•••• •••• ${clean.slice(-4)}`;
}

function scanBrowserStorageForIdentityKeys(): string[] {
  if (typeof window === 'undefined') return [];
  const suspicious =
    /(passport|national_id|drivers_license|id_photo|selfie|biometric|identity_image|id_document)/i;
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

async function blobUrlToBase64(objectUrl: string): Promise<string> {
  const res = await fetch(objectUrl);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read captured image.'));
    reader.readAsDataURL(blob);
  });
}

function mapCaseStatusToLifecycle(
  caseStatus: string | undefined,
  fallback: IdentityVerificationLifecycleState,
): IdentityVerificationLifecycleState {
  switch (caseStatus) {
    case 'verified':
      return 'verified';
    case 'failed':
    case 'rejected':
      return 'failed';
    case 'manual_review_required':
      return 'manual_review_required';
    case 'action_required':
      return 'action_required';
    case 'under_review':
    case 'data_extracted':
    case 'structural_validated':
      return 'under_review';
    case 'pending':
      return 'pending';
    default:
      return fallback;
  }
}

function CheckDot({ done }: { done: boolean }) {
  return (
    <span
      className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 ${
        done ? 'bg-emerald-50 text-emerald-600' : 'bg-[#F0EBFF] text-[#7143EC]'
      }`}
    >
      {done ? <Check className="w-3.5 h-3.5" /> : <span className="w-1.5 h-1.5 rounded-full bg-[#7143EC]" />}
    </span>
  );
}

/* ==========================================================================
   SCREEN 1 — Verification Overview (/contributor/verification)
   ========================================================================== */
export function VerificationOverviewPage() {
  const { adapter } = useContributorSession();
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<ContributorVerification | null>(null);
  const [identityCase, setIdentityCase] = useState<IdentityVerificationCase | null>(null);
  const [linkedin, setLinkedin] = useState<LinkedInVerification | null>(null);
  const [profileReady, setProfileReady] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [idRes, caseRes, liRes, profRes] = await Promise.all([
        adapter.verification.getIdentityVerification(),
        adapter.verification.getIdentityCase().catch(() => ({ ok: false, data: null })),
        adapter.verification.getLinkedInVerification(),
        adapter.profile.getProfile().catch(() => ({ ok: false, data: null })),
      ]);
      setIdentity(idRes.data || null);
      setIdentityCase(caseRes.data || null);
      setLinkedin(liRes.data || null);
      const prof = profRes.data;
      setProfileReady(Boolean(prof?.displayName || profile?.displayName));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load verification status.');
    } finally {
      setLoading(false);
    }
  }, [adapter, profile?.displayName]);

  useEffect(() => {
    void load();
  }, [load]);

  const emailComplete = Boolean(user?.email || profile?.email);
  const idState = mapCaseStatusToLifecycle(identityCase?.status, identity?.status || 'not_started');
  const idComplete = idState === 'verified';
  const liState = linkedin?.status || 'not_submitted';
  const liComplete = liState === 'verified';

  const completedCount =
    (emailComplete ? 1 : 0) +
    (profileReady ? 1 : 0) +
    (idComplete ? 1 : 0) +
    (liComplete ? 1 : 0);

  const progressPct = Math.round((completedCount / 4) * 100);

  const checklistRows = [
    {
      id: 'email',
      title: 'Email address',
      subtitle: emailComplete ? 'Verified and secured' : 'Confirm your account email',
      done: emailComplete,
      tag: emailComplete ? 'Complete' : 'Action needed',
      tone: emailComplete ? ('success' as const) : ('lavender' as const),
      href: '/contributor/settings',
    },
    {
      id: 'profile',
      title: 'Profile basics',
      subtitle: profileReady ? 'Your contributor profile is ready' : 'Add your display name and country',
      done: profileReady,
      tag: profileReady ? 'Complete' : 'Action needed',
      tone: profileReady ? ('success' as const) : ('lavender' as const),
      href: '/contributor/profile',
    },
    {
      id: 'identity',
      title: 'Government identity',
      subtitle: 'Confirm your identity with an accepted document',
      done: idComplete,
      tag: idState === 'not_started' ? 'Action needed' : getIdentityLabel(idState),
      tone: idState === 'not_started' ? ('lavender' as const) : getIdentityTone(idState),
      href: '/contributor/verification/identity',
    },
    {
      id: 'linkedin',
      title: 'Professional profile',
      subtitle: 'Connect LinkedIn separately, when available',
      done: liComplete,
      tag: liState === 'not_submitted' ? 'Optional' : getLinkedInLabel(liState),
      tone: liState === 'not_submitted' ? ('neutral' as const) : getLinkedInTone(liState),
      href: '/contributor/verification/linkedin',
    },
  ];

  return (
    <ContributorShell
      title="Verification"
      subtitle="Your verification progress and next steps, all in one place."
      breadcrumbs={[
        { label: 'OppSift', href: '/contributor/dashboard' },
        { label: 'Verification' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading verification status..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Progress Card */}
          <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#192448]">
                  Build a trusted contributor profile
                </h2>
                <p className="text-sm text-[#737B91]">
                  Complete the checks required for the opportunities you want to access.
                </p>
              </div>
              <VerificationProgressRing completed={completedCount} total={4} />
            </div>

            <div className="h-2 rounded-full bg-[#ECECF5] overflow-hidden">
              <div
                className="h-full rounded-full oppsift-primary-gradient transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="divide-y divide-[#ECECF5]">
              {checklistRows.map((row) => (
                <Link
                  key={row.id}
                  to={row.href}
                  className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-1 group hover:bg-[#F8F8FF]/70 -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <CheckDot done={row.done} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#192448] group-hover:text-[#3B63F5] truncate">
                          {row.title}
                        </span>
                        {row.id === 'linkedin' && <LinkedInLogo size="xs" />}
                      </div>
                      <p className="text-xs text-[#737B91] truncate">{row.subtitle}</p>
                    </div>
                  </div>
                  <StatusTag label={row.tag} tone={row.tone} />
                </Link>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-[#ECECF5]">
              <LinkButton to="/contributor/verification/linkedin" variant="secondary" size="sm">
                <LinkedInLogo size="xs" />
                LinkedIn verification
              </LinkButton>
              <LinkButton to="/contributor/verification/identity" variant="primary" size="md">
                {idState === 'not_started' ? 'Start identity verification' : 'Open identity verification'}
              </LinkButton>
            </div>
          </section>

          {/* Right Rail */}
          <div className="lg:col-span-4 space-y-5">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Your information stays protected
              </h3>
              <p className="text-xs text-[#737B91] leading-relaxed">
                See what is collected, why it is needed, who can access it and how to make a privacy request.
              </p>
              <div className="pt-3 border-t border-[#ECECF5]">
                <Link
                  to="/contributor/privacy/identity"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7143EC] hover:text-[#3B63F5]"
                >
                  Open Identity &amp; Privacy
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Before you begin
              </h3>
              <ul className="space-y-3 text-xs font-medium text-[#192448]">
                {[
                  'Have your original document ready',
                  'Find a bright, even-light location',
                  'Use a device with a working camera',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <CheckDot done />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </ContributorShell>
  );
}

/* ==========================================================================
   SCREENS 2–14 — Identity Verification Journey
   (/contributor/verification/identity)
   ========================================================================== */
export function IdentityVerificationPage() {
  const { adapter } = useContributorSession();
  const { profile } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<IdentityFlowStep>('intro');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [arch, setArch] = useState<VerificationArchitectureStatus | null>(null);
  const [record, setRecord] = useState<ContributorVerification | null>(null);
  const [activeCase, setActiveCase] = useState<IdentityVerificationCase | null>(null);
  const [registryCountries, setRegistryCountries] = useState<RegistryCountry[]>([]);
  const [registryProfiles, setRegistryProfiles] = useState<RegistryProfile[]>([]);
  const [supportLevels, setSupportLevels] = useState<Record<string, string>>({});

  // Form state
  const [countryCode, setCountryCode] = useState<string>('GB');
  const [docType, setDocType] = useState<DocumentKind>('national_id');
  const [captures, setCaptures] = useState<Partial<Record<'front' | 'back' | 'selfie', EphemeralCapture>>>({});
  const [details, setDetails] = useState<IdentityDetailsDraft>({
    fullName: profile?.displayName || '',
    documentNumber: '',
    dateOfBirth: '',
    issuingCountry: 'United Kingdom',
    dateOfIssue: '',
    expiryDate: '',
  });
  const [showDocNumber, setShowDocNumber] = useState(false);
  const [verificationMethod, setVerificationMethod] = useState<'selfie' | 'manual'>('selfie');
  const [biometricConsent, setBiometricConsent] = useState(false);
  const [accuracyConfirmed, setAccuracyConfirmed] = useState(false);

  const capturesRef = useRef(captures);
  capturesRef.current = captures;

  useEffect(() => {
    return () => {
      Object.values(capturesRef.current).forEach((cap) => {
        if (cap?.objectUrl) URL.revokeObjectURL(cap.objectUrl);
      });
    };
  }, []);

  const countryOptions = useMemo(() => {
    if (registryCountries.length > 0) {
      return [...registryCountries].sort((a, b) => a.name.localeCompare(b.name));
    }
    return INTERNATIONAL_COUNTRIES.map((c) => ({ code: c.code, name: c.name, supportLevel: 0 }));
  }, [registryCountries]);

  const selectedCountry = useMemo(
    () => countryOptions.find((c) => c.code === countryCode) || { code: countryCode, name: countryCode },
    [countryOptions, countryCode],
  );

  const selectedProfile = useMemo<RegistryProfile | null>(() => {
    if (registryProfiles.length === 0) return null;
    const exact = registryProfiles.find(
      (p) => p.country === countryCode && p.category === docType,
    );
    if (exact) return exact;
    if (docType === 'passport') {
      return registryProfiles.find((p) => p.country === 'ALL' && p.category === 'passport') || null;
    }
    return null;
  }, [registryProfiles, countryCode, docType]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [idRes, caseRes, regRes, archRes] = await Promise.all([
        adapter.verification.getIdentityVerification(),
        adapter.verification.getIdentityCase().catch(() => ({ ok: false, data: null })),
        adapter.verification.getIdentityRegistry().catch(() => ({ ok: false, data: null })),
        fetchVerificationArchitecture().catch(() => null),
      ]);

      const rec = idRes.data || null;
      const c = caseRes.data || null;
      setRecord(rec);
      setActiveCase(c);
      setArch(archRes);

      if (regRes.data) {
        setRegistryCountries(regRes.data.countries || []);
        setRegistryProfiles(regRes.data.profiles || []);
        setSupportLevels(regRes.data.supportLevels || {});
      }

      const initialCountry = c?.countryCode || rec?.countryCode || 'GB';
      setCountryCode(initialCountry);
      if (
        rec?.selectedDocumentType === 'passport' ||
        rec?.selectedDocumentType === 'national_id' ||
        rec?.selectedDocumentType === 'drivers_license'
      ) {
        setDocType(rec.selectedDocumentType);
      }

      const cEntry = (regRes.data?.countries || []).find((x: RegistryCountry) => x.code === initialCountry)
        || INTERNATIONAL_COUNTRIES.find((x) => x.code === initialCountry);
      if (cEntry) {
        setDetails((prev) => ({ ...prev, issuingCountry: cEntry.name }));
      }

      const currentState = mapCaseStatusToLifecycle(c?.status, rec?.status || 'not_started');
      if (currentState !== 'not_started') {
        setStep('status');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load identity verification.');
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCaptureSave = useCallback((cap: EphemeralCapture) => {
    setCaptures((prev) => {
      const old = prev[cap.side];
      if (old?.objectUrl) URL.revokeObjectURL(old.objectUrl);
      return { ...prev, [cap.side]: cap };
    });
  }, []);

  const handleCaptureRemove = useCallback((side: 'front' | 'back' | 'selfie') => {
    setCaptures((prev) => {
      const old = prev[side];
      if (old?.objectUrl) URL.revokeObjectURL(old.objectUrl);
      const next = { ...prev };
      delete next[side];
      return next;
    });
  }, []);

  const needsBack = requiresBackSide(docType);
  const currentState = mapCaseStatusToLifecycle(activeCase?.status, record?.status || 'not_started');

  async function handleSubmitVerification() {
    if (!accuracyConfirmed) {
      setSubmitError('Confirm that the submitted information belongs to you before submitting.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);

    try {
      let targetCase = activeCase;
      if (!targetCase) {
        const created = await adapter.verification.createIdentityCase(countryCode, docType);
        if (created.ok && created.data) {
          targetCase = created.data;
          setActiveCase(created.data);
        } else if (!created.requiresBackendConnection && created.error?.message) {
          setSubmitError(created.error.message);
          setSubmitting(false);
          return;
        }
      }

      if (targetCase) {
        // Persist user-confirmed identity fields via the existing endpoint
        const extractedRes = await adapter.verification.submitIdentityExtracted(
          targetCase.id,
          {
            fullName: details.fullName.trim(),
            documentNumber: details.documentNumber.trim(),
            dateOfBirth: details.dateOfBirth.trim(),
            issuingCountry: details.issuingCountry.trim(),
            dateOfIssue: details.dateOfIssue.trim(),
            expiryDate: details.expiryDate.trim(),
            verificationMethod,
            biometricConsentRecorded: verificationMethod === 'selfie' ? biometricConsent : false,
          },
          {
            fullName: details.fullName.trim(),
            documentNumber: details.documentNumber.trim(),
            dateOfBirth: details.dateOfBirth.trim(),
            issuingCountry: details.issuingCountry.trim(),
            dateOfIssue: details.dateOfIssue.trim(),
            expiryDate: details.expiryDate.trim(),
          },
        );
        if (extractedRes.ok && extractedRes.data) {
          setActiveCase(extractedRes.data);
        }

        // Upload captured evidence only when backend upload is available (never fake success)
        for (const side of ['front', 'back', 'selfie'] as const) {
          const cap = captures[side];
          if (!cap) continue;
          const b64 = await blobUrlToBase64(cap.objectUrl);
          const upRes = await adapter.verification.uploadIdentityEvidence(
            targetCase.id,
            side,
            cap.fileName,
            cap.mimeType,
            b64,
          );
          if (!upRes.ok && !upRes.requiresBackendConnection) {
            setSubmitError(
              upRes.error?.message || `Failed to upload ${side} image. Your case details remain saved.`,
            );
            setSubmitting(false);
            return;
          }
        }
      }

      // Also call legacy session initializer to keep verification overview state in sync
      const sessionRes = await adapter.verification.initiateIdentitySession(countryCode, docType);
      if (sessionRes.data) {
        setRecord(sessionRes.data);
      }

      setStep('status');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit verification.');
    } finally {
      setSubmitting(false);
    }
  }

  const pageMeta: Record<IdentityFlowStep, { title: string; subtitle: string; crumb: string; stage?: 1 | 2 | 3 | 4 }> = {
    intro: {
      title: 'Identity verification',
      subtitle: 'A clear, secure process with an alternative review path when needed.',
      crumb: 'Identity verification',
      stage: 1,
    },
    document_select: {
      title: 'Choose your document',
      subtitle: 'Select the issuing country and a document accepted by the current registry.',
      crumb: 'Choose your document',
      stage: 1,
    },
    document_support: {
      title: 'Document support',
      subtitle: 'Understand which checks are actually available for the selected document.',
      crumb: 'Document support',
    },
    capture_front: {
      title: 'Capture your document',
      subtitle: 'Use the secure camera to capture the front side required by its registry definition.',
      crumb: 'Capture your document',
    },
    capture_back: {
      title: 'Capture the reverse side',
      subtitle: 'Use the secure camera to capture the reverse side required for this document.',
      crumb: 'Capture the reverse side',
    },
    preview: {
      title: 'Review your document images',
      subtitle: 'Retake any unclear image before you submit your information.',
      crumb: 'Review your document images',
      stage: 2,
    },
    details: {
      title: 'Confirm your identity details',
      subtitle: 'Review and correct extracted information before continuing.',
      crumb: 'Confirm your identity details',
      stage: 3,
    },
    selfie_consent: {
      title: 'Choose your verification method',
      subtitle: 'A non-biometric alternative must remain visible and usable.',
      crumb: 'Choose your verification method',
    },
    selfie_capture: {
      title: 'Complete the selfie step',
      subtitle: 'Only run this step after explicit consent and where the configured method supports it.',
      crumb: 'Complete the selfie step',
    },
    submit: {
      title: 'Review and submit',
      subtitle: 'Your 24-hour review target starts after the completed submission is accepted.',
      crumb: 'Review and submit',
      stage: 4,
    },
    status: {
      title:
        currentState === 'verified'
          ? 'Identity verification approved'
          : currentState === 'action_required' ||
              currentState === 'manual_review_required' ||
              currentState === 'failed'
            ? 'Additional review required'
            : 'Verification status',
      subtitle:
        currentState === 'verified'
          ? 'A final approved outcome with a clear explanation of what changes next.'
          : currentState === 'action_required' ||
              currentState === 'manual_review_required' ||
              currentState === 'failed'
            ? 'Explain the reason and the next step without treating uncertainty as rejection.'
            : 'Track your case and the review target from the successful submission timestamp.',
      crumb:
        currentState === 'verified'
          ? 'Identity verification approved'
          : currentState === 'action_required' ||
              currentState === 'manual_review_required' ||
              currentState === 'failed'
            ? 'Additional review required'
            : 'Verification status',
    },
  };

  const meta = pageMeta[step];
  const capturedDocCount = (captures.front ? 1 : 0) + (captures.back ? 1 : 0);
  const supportLevelText =
    selectedProfile?.supportLevel !== undefined
      ? supportLevels[String(selectedProfile.supportLevel)] || `Level ${selectedProfile.supportLevel}`
      : selectedCountry.supportLevel !== undefined
        ? supportLevels[String(selectedCountry.supportLevel)] || 'Country selectable (manual review available)'
        : 'Country selectable (manual review available)';

  return (
    <ContributorShell
      title={meta.title}
      subtitle={meta.subtitle}
      breadcrumbs={[
        { label: 'OppSift', href: '/contributor/verification' },
        { label: meta.crumb },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading identity verification..." />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : (
        <div className="space-y-6">
          {meta.stage && <VerificationStepper activeStage={meta.stage} />}

          {/* SCREEN 2: Intro */}
          {step === 'intro' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-6">
                <div className="space-y-2">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#192448]">
                    Verify once. Work with confidence.
                  </h2>
                  <p className="text-sm text-[#737B91] leading-relaxed max-w-2xl">
                    We use your identity information to help protect the OppSift marketplace and meet project eligibility requirements. You stay in control of your data.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    {
                      icon: CreditCard,
                      title: '1. Choose a document',
                      body: 'Select a document issued in your country. We show which checks are available.',
                    },
                    {
                      icon: ScanFace,
                      title: '2. Capture securely',
                      body: 'Use your camera to capture clear images. Review each image before submitting.',
                    },
                    {
                      icon: Check,
                      title: '3. Review outcome',
                      body: 'Track your case and receive a decision or a request for more information.',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="rounded-xl bg-white border border-[#ECECF5] p-4 space-y-2.5"
                      >
                        <div className="w-9 h-9 rounded-xl bg-[#F0EBFF] text-[#7143EC] inline-flex items-center justify-center">
                          <Icon className="w-4.5 h-4.5" />
                        </div>
                        <div className="text-sm font-bold text-[#192448]">{item.title}</div>
                        <p className="text-xs text-[#737B91] leading-relaxed">{item.body}</p>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 px-4 py-3 text-xs text-[#4C5570]">
                  Privacy first. Your document is not placed in your public contributor profile. Access is restricted and recorded.
                </div>
              </section>

              <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  What you will need
                </h3>
                <ul className="space-y-3.5 text-xs">
                  {[
                    { title: 'Original, valid document', note: 'Not a screenshot or photocopy' },
                    { title: 'Camera access', note: 'You control camera permission' },
                    { title: 'A few minutes', note: 'Timing depends on review needs' },
                  ].map((req) => (
                    <li key={req.title} className="flex items-start gap-2.5">
                      <CheckDot done />
                      <div>
                        <div className="font-semibold text-[#192448]">{req.title}</div>
                        <div className="text-[#737B91]">{req.note}</div>
                      </div>
                    </li>
                  ))}
                </ul>

                <p className="text-xs text-[#737B91] pt-3 border-t border-[#ECECF5] leading-relaxed">
                  Not able to use a camera or an automated check? You can request an alternative manual review.
                </p>

                <Button
                  variant="primary"
                  size="md"
                  className="w-full justify-center"
                  onClick={() => setStep('document_select')}
                >
                  Continue to document selection
                </Button>
              </aside>
            </div>
          )}

          {/* SCREEN 3: Country & Document Selection */}
          {step === 'document_select' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-5">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#192448]">
                  Where was your document issued?
                </h2>

                <label className="block space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                    Issuing country
                  </span>
                  <select
                    value={countryCode}
                    onChange={(e) => {
                      const nextCode = e.target.value;
                      setCountryCode(nextCode);
                      const entry = countryOptions.find((c) => c.code === nextCode);
                      if (entry) {
                        setDetails((prev) => ({ ...prev, issuingCountry: entry.name }));
                      }
                    }}
                    className="w-full h-11 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 text-sm font-medium text-[#192448] focus:outline-2 focus:outline-[#3B63F5]"
                  >
                    {countryOptions.map((c) => (
                      <option key={c.code} value={c.code}>
                        {countryFlag(c.code)} {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-2.5">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                    Choose a document type
                  </span>
                  {DOCUMENT_OPTIONS.map((opt) => {
                    const selected = docType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDocType(opt.id)}
                        className={`w-full text-left rounded-2xl border p-4 flex items-center justify-between gap-4 transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#F8F8FF] border-[#7143EC] shadow-[0_0_0_1px_rgba(113,67,236,0.25)]'
                            : 'bg-white border-[#ECECF5] hover:border-[#3B63F5]/40'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#7143EC] inline-flex items-center justify-center shrink-0">
                            {opt.id === 'passport' ? (
                              <Globe className="w-4.5 h-4.5" />
                            ) : opt.id === 'national_id' ? (
                              <FileText className="w-4.5 h-4.5" />
                            ) : (
                              <CreditCard className="w-4.5 h-4.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#192448]">{opt.title}</div>
                            <div className="text-xs text-[#737B91]">{opt.subtitle}</div>
                          </div>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
                            selected
                              ? 'bg-[#F0EBFF] text-[#7143EC]'
                              : 'bg-[#F8F8FF] text-[#737B91]'
                          }`}
                        >
                          {selected ? 'Selected' : 'Select'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('intro')}
                    className="text-xs font-medium text-[#737B91] hover:text-[#192448] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('document_support')}
                    className="text-xs font-semibold text-[#3B63F5] hover:underline cursor-pointer"
                  >
                    View full document support →
                  </button>
                </div>
              </section>

              <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                <div className="space-y-1">
                  <h3 className="font-display text-base font-bold text-[#192448]">
                    Support for this document
                  </h3>
                  <p className="text-xs text-[#737B91]">
                    Checks shown come from the active country and document registry.
                  </p>
                </div>

                <div className="space-y-3 text-xs">
                  {[
                    {
                      title: 'Camera capture',
                      note: needsBack ? 'Guided front and back capture' : 'Front photo page capture',
                      tag: 'Available',
                      tone: 'info' as const,
                    },
                    {
                      title: 'Text extraction',
                      note: 'Only where configured',
                      tag: selectedProfile?.supportedChecks?.includes('ocr') ? 'Registry' : 'Manual',
                      tone: 'info' as const,
                    },
                    {
                      title: 'Document checks',
                      note: 'Not proof of authenticity',
                      tag: selectedProfile ? `Level ${selectedProfile.supportLevel ?? 0}` : 'Registry',
                      tone: 'info' as const,
                    },
                    {
                      title: 'Alternative review',
                      note: 'Manual route',
                      tag: 'Fallback',
                      tone: 'success' as const,
                    },
                  ].map((item) => (
                    <div key={item.title} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#192448]">{item.title}</div>
                        <div className="text-[#737B91]">{item.note}</div>
                      </div>
                      <StatusTag label={item.tag} tone={item.tone} />
                    </div>
                  ))}
                </div>

                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                  An unavailable automated check must not cause an automatic rejection.
                </div>

                <Button
                  variant="primary"
                  size="md"
                  className="w-full justify-center"
                  onClick={() => setStep('capture_front')}
                >
                  Continue
                </Button>
              </aside>
            </div>
          )}

          {/* SCREEN 4: Document Support Details */}
          {step === 'document_support' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#192448]">
                        {selectedCountry.name} ·{' '}
                        {DOCUMENT_OPTIONS.find((d) => d.id === docType)?.title}
                      </h2>
                      <p className="text-xs text-[#737B91] mt-0.5">{supportLevelText}</p>
                    </div>
                    <StatusTag
                      label={selectedProfile ? 'Registry profile active' : 'Registry fallback'}
                      tone="lavender"
                    />
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#ECECF5] text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                          <th className="py-2.5 pr-4">Capability</th>
                          <th className="py-2.5 pr-4">Meaning</th>
                          <th className="py-2.5 text-right">Availability</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECECF5] text-xs">
                        {[
                          {
                            cap: 'Document selection',
                            meaning: 'Contributor can select this document',
                            value: 'Available',
                            tone: 'success' as const,
                          },
                          {
                            cap: 'OCR extraction',
                            meaning: 'Read visible text from a capture',
                            value: selectedProfile?.supportedChecks?.includes('ocr')
                              ? 'Configured'
                              : 'Not configured',
                            tone: selectedProfile?.supportedChecks?.includes('ocr')
                              ? ('info' as const)
                              : ('neutral' as const),
                          },
                          {
                            cap: 'Structural validation',
                            meaning: 'Check expected fields and format',
                            value: selectedProfile?.supportedChecks?.includes('mrz_check_digits')
                              ? 'Registry rule'
                              : 'Manual check',
                            tone: selectedProfile?.supportedChecks?.includes('mrz_check_digits')
                              ? ('info' as const)
                              : ('neutral' as const),
                          },
                          {
                            cap: 'Issuer verification',
                            meaning: 'Check trusted issuer evidence',
                            value: selectedProfile?.digitalSignature ? 'Supported' : 'Unavailable',
                            tone: selectedProfile?.digitalSignature
                              ? ('success' as const)
                              : ('neutral' as const),
                          },
                          {
                            cap: 'NFC chip checks',
                            meaning: 'Read and authenticate a supported chip',
                            value: selectedProfile?.nfc ? 'Supported' : 'Unavailable',
                            tone: selectedProfile?.nfc ? ('success' as const) : ('neutral' as const),
                          },
                          {
                            cap: 'Manual review',
                            meaning: 'Human assessment when automation is limited',
                            value: 'Available',
                            tone: 'success' as const,
                          },
                        ].map((row) => (
                          <tr key={row.cap}>
                            <td className="py-3.5 pr-4 font-semibold text-[#192448]">{row.cap}</td>
                            <td className="py-3.5 pr-4 text-[#737B91]">{row.meaning}</td>
                            <td className="py-3.5 text-right">
                              <StatusTag label={row.value} tone={row.tone} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <Button variant="secondary" size="sm" onClick={() => setStep('document_select')}>
                      Back to document selection
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => setStep('capture_front')}>
                      Continue to capture
                    </Button>
                  </div>
                </section>

                <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                  <div className="space-y-2">
                    <h3 className="font-display text-base font-bold text-[#192448]">
                      What these checks mean
                    </h3>
                    <p className="text-xs text-[#737B91] leading-relaxed">
                      Text extraction, format checks and matching fields can help detect errors. They do not prove a document is genuine.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#ECECF5] space-y-3">
                    <h4 className="text-sm font-bold text-[#192448]">Need another option?</h4>
                    <p className="text-xs text-[#737B91] leading-relaxed">
                      If your document is not listed, request manual review rather than selecting a different document type.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-center"
                      onClick={() => {
                        setVerificationMethod('manual');
                        setStep('submit');
                      }}
                    >
                      Request manual review
                    </Button>
                  </div>
                </aside>
              </div>

              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
                Support states above reflect the active registry entry returned by the server
                {selectedProfile?.lastReviewed ? ` (last reviewed ${selectedProfile.lastReviewed}).` : '.'}
              </div>
            </div>
          )}

          {/* SCREEN 5: Front Document Capture */}
          {step === 'capture_front' && (
            <VerificationCameraStep
              mode="document"
              docType={docType}
              activeSide="front"
              stepBadge={needsBack ? 'Step 1 of 2' : 'Step 1 of 1'}
              capture={captures.front}
              onCaptureSave={handleCaptureSave}
              onCaptureRemove={handleCaptureRemove}
              onBack={() => setStep('document_select')}
              onContinue={() => setStep(needsBack ? 'capture_back' : 'preview')}
              continueLabel={needsBack ? 'Continue to back side' : 'Review document images'}
              onRequestManualReview={() => {
                setVerificationMethod('manual');
                setStep('details');
              }}
            />
          )}

          {/* SCREEN 6: Back Document Capture */}
          {step === 'capture_back' && (
            <VerificationCameraStep
              mode="document"
              docType={docType}
              activeSide="back"
              stepBadge="Step 2 of 2"
              capture={captures.back}
              onCaptureSave={handleCaptureSave}
              onCaptureRemove={handleCaptureRemove}
              onBack={() => setStep('capture_front')}
              onContinue={() => setStep('preview')}
              continueLabel="Review document images"
              onRequestManualReview={() => {
                setVerificationMethod('manual');
                setStep('details');
              }}
            />
          )}

          {/* SCREEN 7: Image Preview & Confirmation */}
          {step === 'preview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    Review your captures
                  </h2>
                  <StatusTag
                    label={`${capturedDocCount} image${capturedDocCount === 1 ? '' : 's'} captured`}
                    tone={capturedDocCount > 0 ? 'success' : 'neutral'}
                  />
                </div>

                <div className={`grid grid-cols-1 ${needsBack ? 'sm:grid-cols-2' : ''} gap-4`}>
                  {(['front', ...(needsBack ? ['back'] : [])] as Array<'front' | 'back'>).map((side) => {
                    const cap = captures[side];
                    return (
                      <div key={side} className="space-y-2.5">
                        <div className="aspect-[1.586/1] rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] overflow-hidden flex items-center justify-center p-2">
                          {cap ? (
                            <img
                              src={cap.objectUrl}
                              alt={`${side} document capture`}
                              className="w-full h-full object-contain rounded-xl"
                            />
                          ) : (
                            <span className="text-xs text-[#737B91]">No {side} image captured</span>
                          )}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[#192448] capitalize">
                            {side} side
                          </div>
                          <p className="text-xs text-[#737B91]">
                            {cap
                              ? `${cap.width}×${cap.height}px · ${formatBytes(cap.sizeBytes)}`
                              : 'Check all edges and details are visible.'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 px-4 py-3 text-xs text-[#4C5570]">
                  Your images are still in the review step. They are transmitted only after you confirm and submit.
                </div>
              </section>

              <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  Image quality checklist
                </h3>
                <ul className="space-y-3 text-xs font-medium text-[#192448]">
                  {[
                    'Full document is visible',
                    'Text is readable',
                    'No strong glare or blur',
                    'Correct document and side',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <CheckDot done />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="space-y-2.5 pt-2">
                  <Button
                    variant="primary"
                    size="md"
                    className="w-full justify-center"
                    onClick={() => setStep('details')}
                  >
                    Confirm images and continue
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-center"
                    onClick={() => setStep('capture_front')}
                  >
                    Retake front or back
                  </Button>
                </div>
              </aside>
            </div>
          )}

          {/* SCREEN 8: Confirm Identity Details */}
          {step === 'details' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-5">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Confirm the details
                </h2>

                <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 px-4 py-3 text-xs text-[#4C5570]">
                  Text extraction can make mistakes. You can edit incorrect fields. A match does not by itself prove document authenticity.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                      Full name
                    </span>
                    <input
                      type="text"
                      value={details.fullName}
                      onChange={(e) => setDetails({ ...details, fullName: e.target.value })}
                      placeholder="Full legal name"
                      className="w-full h-11 rounded-xl border border-[#ECECF5] bg-white px-3.5 text-sm text-[#192448] focus:outline-2 focus:outline-[#3B63F5]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                      Document number
                    </span>
                    <div className="relative">
                      <input
                        type="text"
                        value={showDocNumber ? details.documentNumber : details.documentNumber ? maskDocumentNumber(details.documentNumber) : ''}
                        onFocus={() => setShowDocNumber(true)}
                        onChange={(e) => setDetails({ ...details, documentNumber: e.target.value })}
                        placeholder="Enter document number"
                        className="w-full h-11 rounded-xl border border-[#ECECF5] bg-white pl-3.5 pr-10 text-sm text-[#192448] focus:outline-2 focus:outline-[#3B63F5]"
                      />
                      <button
                        type="button"
                        aria-label={showDocNumber ? 'Mask document number' : 'Show document number'}
                        onClick={() => setShowDocNumber((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#737B91] hover:text-[#192448] cursor-pointer"
                      >
                        {showDocNumber ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                      Date of birth
                    </span>
                    <input
                      type="date"
                      value={details.dateOfBirth}
                      onChange={(e) => setDetails({ ...details, dateOfBirth: e.target.value })}
                      className="w-full h-11 rounded-xl border border-[#ECECF5] bg-white px-3.5 text-sm text-[#192448] focus:outline-2 focus:outline-[#3B63F5]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                      Issuing country
                    </span>
                    <input
                      type="text"
                      value={details.issuingCountry}
                      onChange={(e) => setDetails({ ...details, issuingCountry: e.target.value })}
                      className="w-full h-11 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 text-sm text-[#192448]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                      Date of issue
                    </span>
                    <input
                      type="date"
                      value={details.dateOfIssue}
                      onChange={(e) => setDetails({ ...details, dateOfIssue: e.target.value })}
                      className="w-full h-11 rounded-xl border border-[#ECECF5] bg-white px-3.5 text-sm text-[#192448] focus:outline-2 focus:outline-[#3B63F5]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                      Expiry date
                    </span>
                    <input
                      type="date"
                      value={details.expiryDate}
                      onChange={(e) => setDetails({ ...details, expiryDate: e.target.value })}
                      className="w-full h-11 rounded-xl border border-[#ECECF5] bg-white px-3.5 text-sm text-[#192448] focus:outline-2 focus:outline-[#3B63F5]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="sm" onClick={() => setStep('preview')}>
                    Back
                  </Button>
                  <Button variant="primary" size="md" onClick={() => setStep('selfie_consent')}>
                    Save and continue
                  </Button>
                </div>
              </section>

              <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  Document comparison
                </h3>
                <div className="aspect-[1.586/1] rounded-xl bg-[#F8F8FF] border border-[#ECECF5] overflow-hidden flex items-center justify-center p-2">
                  {captures.front ? (
                    <img
                      src={captures.front.objectUrl}
                      alt="Front capture for comparison"
                      className="w-full h-full object-contain rounded-lg"
                    />
                  ) : (
                    <span className="text-xs text-[#737B91] text-center px-4">
                      No front image captured yet
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#737B91] leading-relaxed">
                  Use the original document to confirm every field. Sensitive numbers stay partially masked in this view.
                </p>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                  If text extraction is unavailable or unreliable, request manual review instead of guessing.
                </div>
              </aside>
            </div>
          )}

          {/* SCREEN 9: Selfie Consent & Method Selection */}
          {step === 'selfie_consent' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-5">
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    Choose how you would like to continue
                  </h2>
                  <p className="text-sm text-[#737B91] leading-relaxed">
                    Some verification paths may request a selfie comparison. Read the explanation and give explicit consent before the camera starts.
                  </p>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setVerificationMethod('selfie')}
                    className={`w-full text-left rounded-2xl border p-4 flex items-center justify-between gap-4 cursor-pointer transition-all ${
                      verificationMethod === 'selfie'
                        ? 'bg-[#F8F8FF] border-[#7143EC] shadow-[0_0_0_1px_rgba(113,67,236,0.25)]'
                        : 'bg-white border-[#ECECF5] hover:border-[#3B63F5]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#7143EC] inline-flex items-center justify-center shrink-0">
                        <ScanFace className="w-5 h-5" />
                      </span>
                      <div>
                        <div className="text-sm font-bold text-[#192448]">
                          Continue with selfie check
                        </div>
                        <p className="text-xs text-[#737B91]">
                          Guided capture where supported and required by verification policy.
                        </p>
                      </div>
                    </div>
                    <StatusTag label="Consent required" tone="warning" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setVerificationMethod('manual')}
                    className={`w-full text-left rounded-2xl border p-4 flex items-center justify-between gap-4 cursor-pointer transition-all ${
                      verificationMethod === 'manual'
                        ? 'bg-[#F8F8FF] border-[#7143EC] shadow-[0_0_0_1px_rgba(113,67,236,0.25)]'
                        : 'bg-white border-[#ECECF5] hover:border-[#3B63F5]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#7143EC] inline-flex items-center justify-center shrink-0">
                        <UserCheck className="w-5 h-5" />
                      </span>
                      <div>
                        <div className="text-sm font-bold text-[#192448]">
                          Request non-biometric review
                        </div>
                        <p className="text-xs text-[#737B91]">
                          Ask a trained reviewer to assess evidence without selfie comparison.
                        </p>
                      </div>
                    </div>
                    <StatusTag label="Alternative path" tone="success" />
                  </button>
                </div>

                {verificationMethod === 'selfie' && (
                  <label className="flex items-start gap-2.5 text-xs text-[#4C5570] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={biometricConsent}
                      onChange={(e) => setBiometricConsent(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I have read the biometric processing explanation and explicitly consent to this selfie step.
                    </span>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button
                    variant="primary"
                    size="md"
                    disabled={verificationMethod === 'selfie' && !biometricConsent}
                    onClick={() =>
                      setStep(verificationMethod === 'selfie' ? 'selfie_capture' : 'submit')
                    }
                  >
                    {verificationMethod === 'selfie'
                      ? 'Continue with selfie check'
                      : 'Continue to review'}
                  </Button>
                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => {
                      setVerificationMethod('manual');
                      setStep('submit');
                    }}
                  >
                    Use manual review
                  </Button>
                </div>
              </section>

              <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  Your choices matter
                </h3>
                <ul className="space-y-3 text-xs font-medium text-[#192448]">
                  {[
                    'Consent is specific to this step',
                    'You can choose an alternative route',
                    'Access to biometric evidence is restricted',
                    'Retention rules appear in Identity & Privacy',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <CheckDot done />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                  Do not describe simple face landmarks or timed prompts as spoof-proof liveness.
                </div>
              </aside>
            </div>
          )}

          {/* SCREEN 10: Selfie Capture */}
          {step === 'selfie_capture' && (
            <VerificationCameraStep
              mode="selfie"
              docType={docType}
              activeSide="selfie"
              consentRecorded={biometricConsent}
              capture={captures.selfie}
              onCaptureSave={handleCaptureSave}
              onCaptureRemove={handleCaptureRemove}
              onBack={() => setStep('selfie_consent')}
              onContinue={() => setStep('submit')}
              continueLabel="Continue to final review"
              onRequestManualReview={() => {
                setVerificationMethod('manual');
                setStep('submit');
              }}
            />
          )}

          {/* SCREEN 11: Review & Submit */}
          {step === 'submit' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    Review and submit your verification
                  </h2>
                  <p className="text-xs text-[#737B91]">
                    Check the summary below. Your case is not submitted until you confirm.
                  </p>
                </div>

                <div className="divide-y divide-[#ECECF5]">
                  {[
                    {
                      title: 'Document images',
                      detail:
                        capturedDocCount > 0
                          ? `${capturedDocCount} file${capturedDocCount === 1 ? '' : 's'} reviewed (${selectedCountry.name} · ${DOCUMENT_OPTIONS.find((d) => d.id === docType)?.title})`
                          : `${selectedCountry.name} · ${DOCUMENT_OPTIONS.find((d) => d.id === docType)?.title} (manual review route)`,
                    },
                    {
                      title: 'Identity details',
                      detail: details.fullName
                        ? `${details.fullName}${details.expiryDate ? ` · Expires ${details.expiryDate}` : ''}`
                        : 'No extracted fields entered',
                    },
                    {
                      title: 'Selfie step',
                      detail:
                        verificationMethod === 'selfie'
                          ? captures.selfie
                            ? 'Selfie captured with explicit consent'
                            : 'Consent recorded'
                          : 'Non-biometric manual review requested',
                    },
                  ].map((item) => (
                    <div key={item.title} className="flex items-start gap-3 py-3.5 first:pt-1 last:pb-1">
                      <CheckDot done />
                      <div>
                        <div className="text-sm font-bold text-[#192448]">{item.title}</div>
                        <p className="text-xs text-[#737B91]">{item.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 px-4 py-3 text-xs text-[#4C5570]">
                  By submitting, you confirm the details are accurate and acknowledge the identity verification privacy notice.
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#192448] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accuracyConfirmed}
                    onChange={(e) => {
                      setAccuracyConfirmed(e.target.checked);
                      if (submitError) setSubmitError(null);
                    }}
                    className="mt-0.5"
                  />
                  <span>I confirm the information submitted is accurate and belongs to me.</span>
                </label>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <Button variant="secondary" size="sm" onClick={() => setStep('selfie_consent')}>
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    loading={submitting}
                    disabled={!accuracyConfirmed || submitting}
                    onClick={() => void handleSubmitVerification()}
                  >
                    {submitting ? 'Submitting...' : 'Submit verification'}
                  </Button>
                </div>
              </section>

              <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  What happens next?
                </h3>
                <ol className="space-y-4 text-xs">
                  {[
                    {
                      active: true,
                      title: 'Submission received',
                      note: 'Completed case is timestamped.',
                    },
                    {
                      active: false,
                      title: 'Checks and review',
                      note: 'Automated checks where supported; human review where needed.',
                    },
                    {
                      active: false,
                      title: 'Decision or next step',
                      note: 'You see the outcome and any action required.',
                    },
                  ].map((item) => (
                    <li key={item.title} className="flex items-start gap-3">
                      <span
                        className={`w-4 h-4 rounded-full border-2 mt-0.5 shrink-0 ${
                          item.active
                            ? 'border-[#7143EC] bg-[#F0EBFF]'
                            : 'border-[#ECECF5] bg-white'
                        }`}
                      />
                      <div>
                        <div className="font-semibold text-[#192448]">{item.title}</div>
                        <p className="text-[#737B91]">{item.note}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                  The 24-hour target begins after successful submission, not when the form is opened.
                </div>
              </aside>
            </div>
          )}

          {/* SCREENS 12, 13, 14: Outcomes */}
          {step === 'status' && (
            <>
              {/* SCREEN 13: Approved / Verified */}
              {currentState === 'verified' ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center">
                      <Check className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        Verification complete
                      </p>
                      <h2 className="font-display text-2xl font-bold text-[#192448]">
                        Your identity has been verified
                      </h2>
                      <p className="text-sm text-[#737B91]">
                        Your case has received a final approved decision. Your verification status will be reflected in your contributor workspace.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#ECECF5] text-xs">
                      <div>
                        <span className="text-[#737B91] block uppercase font-bold tracking-wider text-[10px]">
                          Case reference
                        </span>
                        <span className="font-mono-data text-sm font-bold text-[#192448]">
                          {maskReference(activeCase?.id || record?.providerSessionReference)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#737B91] block uppercase font-bold tracking-wider text-[10px]">
                          Decision date
                        </span>
                        <span className="text-sm font-semibold text-[#192448]">
                          {activeCase?.updatedAt || record?.lastUpdatedAt
                            ? formatInternationalDate(activeCase?.updatedAt || record!.lastUpdatedAt!)
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#737B91] block uppercase font-bold tracking-wider text-[10px]">
                          Decision
                        </span>
                        <span className="text-sm font-semibold text-[#192448]">Approved</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <LinkButton to="/contributor/dashboard" variant="primary" size="md">
                        Return to workspace
                      </LinkButton>
                      <LinkButton to="/contributor/privacy/identity" variant="secondary" size="md">
                        View Identity &amp; Privacy
                      </LinkButton>
                    </div>
                  </section>

                  <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                    <h3 className="font-display text-base font-bold text-[#192448]">
                      What this means
                    </h3>
                    <ul className="space-y-3 text-xs font-medium text-[#192448]">
                      {[
                        'Your identity check is complete',
                        'Only minimum status is shared',
                        'Raw evidence is not public',
                      ].map((item) => (
                        <li key={item} className="flex items-center gap-2.5">
                          <CheckDot done />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 p-3.5 text-xs text-[#4C5570]">
                      A verified identity does not guarantee acceptance into every project. Individual project eligibility rules still apply.
                    </div>
                  </aside>
                </div>
              ) : currentState === 'action_required' ||
                currentState === 'manual_review_required' ||
                currentState === 'failed' ? (
                /* SCREEN 14: Additional Review / Action Required / Declined */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-5">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 inline-flex items-center justify-center">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                        {currentState === 'failed' ? 'Review outcome' : 'Additional review required'}
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-[#192448]">
                        We need another step to complete your review
                      </h2>
                      <p className="text-sm text-[#737B91] leading-relaxed">
                        {currentState === 'failed'
                          ? 'Your submission could not be verified automatically or during review. You can retry with clearer images or contact support to appeal.'
                          : 'This does not mean your identity has been rejected. Some document checks could not be completed automatically, so your case needs a human reviewer or additional information.'}
                      </p>
                    </div>

                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
                      {record?.reviewerMessage ||
                        'The selected document check requires human review or updated evidence.'}
                    </div>

                    <div className="space-y-2 text-xs text-[#4C5570]">
                      <div className="font-bold uppercase tracking-wider text-[10px] text-[#737B91]">
                        What you can do
                      </div>
                      <ol className="list-decimal list-inside space-y-1.5">
                        <li>Continue with manual review using evidence already submitted.</li>
                        <li>Provide a clearer image if the reviewer requests one.</li>
                        <li>Ask for an appeal or contact support if you disagree.</li>
                      </ol>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-1">
                      <Button variant="primary" size="md" onClick={() => setStep('document_select')}>
                        {currentState === 'failed' ? 'Start updated submission' : 'Continue to manual review'}
                      </Button>
                      <LinkButton to="/contributor/support" variant="secondary" size="md">
                        Contact support
                      </LinkButton>
                    </div>
                  </section>

                  <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                    <h3 className="font-display text-base font-bold text-[#192448]">Your case</h3>
                    <div className="space-y-3 text-xs border-b border-[#ECECF5] pb-4">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#737B91]">
                          Case reference
                        </span>
                        <span className="font-mono-data text-sm font-bold text-[#192448]">
                          {maskReference(activeCase?.id || record?.providerSessionReference)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#737B91] mb-1">
                          Current status
                        </span>
                        <StatusTag label={getIdentityLabel(currentState)} tone={getIdentityTone(currentState)} />
                      </div>
                    </div>
                    <p className="text-xs text-[#737B91] leading-relaxed">
                      Every final decision must include a reason, reviewer identity and an appeal route.
                    </p>
                  </aside>
                </div>
              ) : (
                /* SCREEN 12: Under Review / Pending */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h2 className="font-display text-lg font-bold text-[#192448]">
                          Your verification is under review
                        </h2>
                        <p className="text-sm text-[#737B91]">
                          We have received your verification submission details.
                        </p>
                      </div>
                      <StatusTag
                        label={getIdentityLabel(currentState)}
                        tone={getIdentityTone(currentState)}
                      />
                    </div>

                    <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 px-4 py-3 text-xs text-[#4C5570]">
                      Review target: within 24 hours of successful submission. Complex or unsupported checks may be routed for manual review.
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#737B91]">
                          Case reference
                        </span>
                        <span className="font-mono-data text-sm font-bold text-[#192448]">
                          {maskReference(activeCase?.id || record?.providerSessionReference)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#737B91]">
                          Submitted
                        </span>
                        <span className="text-sm font-semibold text-[#192448]">
                          {activeCase?.createdAt || record?.lastUpdatedAt
                            ? formatInternationalDate(activeCase?.createdAt || record!.lastUpdatedAt!)
                            : 'Not yet timestamped by server'}
                        </span>
                      </div>
                    </div>

                    <ol className="space-y-4 text-xs pt-2 border-t border-[#ECECF5]">
                      {[
                        { active: true, title: 'Submission received', note: 'Completed case accepted and timestamped.' },
                        { active: true, title: 'Initial checks', note: 'Registry-supported checks are processed where configured.' },
                        { active: false, title: 'Reviewer decision', note: 'Pending. No outcome has been assumed.' },
                      ].map((item) => (
                        <li key={item.title} className="flex items-start gap-3">
                          <span
                            className={`w-4 h-4 rounded-full border-2 mt-0.5 shrink-0 ${
                              item.active
                                ? 'border-[#7143EC] bg-[#F0EBFF]'
                                : 'border-[#ECECF5] bg-white'
                            }`}
                          />
                          <div>
                            <div className="font-semibold text-[#192448]">{item.title}</div>
                            <p className="text-[#737B91]">{item.note}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>

                  <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                    <h3 className="font-display text-base font-bold text-[#192448]">
                      While you wait
                    </h3>
                    <p className="text-xs text-[#737B91] leading-relaxed">
                      You can leave this page. We will show updates in your workspace and notify you when a decision is recorded.
                    </p>
                    <ul className="space-y-3 text-xs font-medium text-[#192448]">
                      {[
                        'Documents are not public',
                        'Privacy controls remain available',
                        'Support can help with delays',
                      ].map((item) => (
                        <li key={item} className="flex items-center gap-2.5">
                          <CheckDot done />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <LinkButton
                      to="/contributor/privacy/identity"
                      variant="outline"
                      size="sm"
                      className="w-full justify-center"
                    >
                      Open Identity &amp; Privacy
                    </LinkButton>
                  </aside>
                </div>
              )}

              {!arch?.identityVerification.configured && (
                <p className="text-[11px] text-[#737B91]">
                  Live automated verification provider is not configured in this environment. Status reflects the active application record.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </ContributorShell>
  );
}

/* ==========================================================================
   SCREEN 15 — Identity & Privacy
   (/contributor/privacy/identity & /contributor/verification/data)
   ========================================================================== */
export function IdentityPrivacyCentrePage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<ContributorVerification | null>(null);
  const [activeCase, setActiveCase] = useState<IdentityVerificationCase | null>(null);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [browserHits, setBrowserHits] = useState<string[]>([]);
  const [activeModal, setActiveModal] = useState<null | 'collect' | 'export' | 'delete' | 'history'>(null);
  const [deleteChecked, setDeleteChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteResult, setDeleteResult] = useState<{ ok: boolean; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [idRes, caseRes, delRes] = await Promise.all([
        adapter.verification.getIdentityVerification(),
        adapter.verification.getIdentityCase().catch(() => ({ ok: false, data: null })),
        adapter.verification.listIdentityDeletions().catch(() => ({ ok: false, data: [] })),
      ]);
      setIdentity(idRes.data || null);
      setActiveCase(caseRes.data || null);
      setReceipts(Array.isArray(delRes.data) ? delRes.data : []);
      setBrowserHits(scanBrowserStorageForIdentityKeys());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load privacy information.');
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleConfirmDelete() {
    if (!deleteChecked) return;
    setDeleting(true);
    setDeleteResult(null);
    const res = await adapter.verification.deleteIdentityData();
    setDeleting(false);
    if (res.ok && res.data) {
      setDeleteResult({
        ok: true,
        message: `Deletion request recorded. Reference: ${res.data.receiptReference}`,
      });
      setDeleteChecked(false);
      await load();
    } else {
      setDeleteResult({
        ok: false,
        message: res.error?.message || 'Unable to process deletion request right now.',
      });
    }
  }

  const caseState = mapCaseStatusToLifecycle(activeCase?.status, identity?.status || 'not_started');

  return (
    <ContributorShell
      title="Identity & Privacy"
      subtitle="Manage identity data, privacy choices, access history and deletion requests."
      breadcrumbs={[
        { label: 'OppSift', href: '/contributor/verification' },
        { label: 'Identity & Privacy' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading Identity & Privacy..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-6">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Identity information and privacy
              </h2>
              <p className="text-xs text-[#737B91]">
                Understand and manage the identity information associated with your account.
              </p>
            </div>

            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#737B91]">
                  Your identity case
                </span>
                <span className="font-mono-data text-base font-bold text-[#192448]">
                  {maskReference(activeCase?.id || identity?.providerSessionReference)}
                </span>
              </div>
              <StatusTag label={getIdentityLabel(caseState)} tone={getIdentityTone(caseState)} />
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#737B91] pb-1">
                Manage your information
              </div>
              <div className="divide-y divide-[#ECECF5]">
                {[
                  {
                    id: 'collect' as const,
                    icon: FileText,
                    title: 'What we collect and why',
                    note: 'Fields, purpose and legal basis for this verification.',
                  },
                  {
                    id: 'export' as const,
                    icon: Download,
                    title: 'Request a copy of your information',
                    note: 'Review available metadata and submit an access request.',
                  },
                  {
                    id: 'delete' as const,
                    icon: Trash2,
                    title: 'Request deletion',
                    note: 'Review retention limits and submit a deletion request.',
                  },
                  {
                    id: 'history' as const,
                    icon: History,
                    title: 'Access and activity history',
                    note: 'See available records and deletion receipts for your account.',
                  },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        setDeleteResult(null);
                        setActiveModal(row.id);
                      }}
                      className="w-full flex items-center justify-between gap-4 py-4 first:pt-2 last:pb-2 text-left group cursor-pointer hover:bg-[#F8F8FF]/70 -mx-2 px-2 rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[#F0EBFF] text-[#7143EC] inline-flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#192448] group-hover:text-[#3B63F5]">
                            {row.title}
                          </div>
                          <p className="text-xs text-[#737B91]">{row.note}</p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#7143EC] shrink-0">
                        View →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
            <h3 className="font-display text-base font-bold text-[#192448]">
              How your information is protected
            </h3>
            <ul className="space-y-3 text-xs font-medium text-[#192448]">
              {[
                'Restricted access for authorized reviewers',
                'Evidence encrypted before storage',
                'Access and decisions are audited',
                'Retention rules are disclosed',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <CheckDot done />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 p-3.5 text-xs text-[#4C5570] leading-relaxed">
              Some records may need to be retained where required by law, security or dispute handling. Browser image storage scan: {browserHits.length === 0 ? '0 keys found.' : `${browserHits.length} key(s) flagged.`}
            </div>

            <div className="pt-3 border-t border-[#ECECF5] space-y-2.5">
              <div className="text-xs font-semibold text-[#192448]">
                Need help with a privacy request?
              </div>
              <LinkButton
                to="/contributor/support"
                variant="outline"
                size="sm"
                className="w-full justify-center"
              >
                Contact privacy support
              </LinkButton>
            </div>
          </aside>

          {/* Interactive Modals */}
          <Modal
            open={activeModal === 'collect'}
            onClose={() => setActiveModal(null)}
            title="What we collect and why"
          >
            <div className="space-y-3 text-xs text-[#4C5570] leading-relaxed">
              <p>
                OppSift collects only the issuing country, document type, submitted identity fields, verification outcome, and reviewer decision metadata needed to meet marketplace trust and eligibility rules.
              </p>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 space-y-1">
                <div><strong className="text-[#192448]">Browser ID image storage:</strong> Disabled ({browserHits.length} keys detected)</div>
                <div><strong className="text-[#192448]">Active country:</strong> {activeCase?.countryCode || identity?.countryCode || 'None'}</div>
                <div><strong className="text-[#192448]">Document type:</strong> {activeCase?.documentType || identity?.selectedDocumentType || 'None'}</div>
              </div>
              <div className="flex justify-end pt-2">
                <Button variant="secondary" size="sm" onClick={() => setActiveModal(null)}>
                  Close
                </Button>
              </div>
            </div>
          </Modal>

          <Modal
            open={activeModal === 'export'}
            onClose={() => setActiveModal(null)}
            title="Request a copy of your information"
          >
            <div className="space-y-4 text-xs text-[#4C5570] leading-relaxed">
              <p>
                You can request a full copy of identity verification metadata stored for your account through Privacy Settings or Support.
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setActiveModal(null)}>
                  Close
                </Button>
                <LinkButton to="/contributor/settings/privacy" variant="primary" size="sm">
                  Open Privacy Settings
                </LinkButton>
              </div>
            </div>
          </Modal>

          <Modal
            open={activeModal === 'delete'}
            onClose={() => setActiveModal(null)}
            title="Request deletion"
          >
            <div className="space-y-4 text-xs text-[#4C5570] leading-relaxed">
              <p>
                Requesting deletion removes eligible verification evidence and personal fields through the server deletion workflow and issues a deletion receipt reference.
              </p>
              <label className="flex items-start gap-2.5 text-[#192448] cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteChecked}
                  onChange={(e) => setDeleteChecked(e.target.checked)}
                  className="mt-0.5"
                />
                <span>I confirm I want to request deletion of my stored identity verification data.</span>
              </label>

              {deleteResult && (
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    deleteResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {deleteResult.message}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setActiveModal(null)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={deleting}
                  disabled={!deleteChecked || deleting}
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleting ? 'Submitting...' : 'Confirm deletion request'}
                </Button>
              </div>
            </div>
          </Modal>

          <Modal
            open={activeModal === 'history'}
            onClose={() => setActiveModal(null)}
            title="Access and activity history"
          >
            <div className="space-y-3 text-xs text-[#4C5570]">
              {receipts.length === 0 ? (
                <p className="text-[#737B91]">
                  No deletion receipts recorded for this account yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {receipts.map((r: any) => (
                    <div
                      key={r.id || r.receipt_reference}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 flex items-center justify-between gap-2"
                    >
                      <span className="font-mono-data font-semibold text-[#192448]">
                        {r.receipt_reference || r.receiptReference}
                      </span>
                      <StatusTag label={r.status || 'completed'} tone="success" />
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-end pt-2">
                <Button variant="secondary" size="sm" onClick={() => setActiveModal(null)}>
                  Close
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      )}
    </ContributorShell>
  );
}

// Preserve backwards-compatible export name for existing imports
export const IdentityDataCentrePage = IdentityPrivacyCentrePage;

/* ==========================================================================
   SCREEN 16 — LinkedIn Verification (/contributor/verification/linkedin)
   ========================================================================== */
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
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await adapter.verification.getLinkedInVerification();
      setRecord(res.data || null);
      if (res.data?.profileUrl) setProfileUrl(res.data.profileUrl);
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
    setNotice(null);

    const check = validateLinkedInProfileUrl(profileUrl);
    if (!check.valid) {
      setError(check.error || 'Enter a valid LinkedIn /in/ profile URL.');
      return;
    }
    if (!ownershipConfirmed || !reviewConsentAccepted) {
      setError('Confirm ownership and review consent before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const serverValidation = await validateLinkedInVerificationDraft({
        profileUrl: check.normalizedUrl,
        ownershipConfirmed,
        reviewConsentAccepted,
      });
      if (!serverValidation.valid) {
        setError('LinkedIn URL validation failed on the server.');
        setSubmitting(false);
        return;
      }

      const saveRes = await adapter.verification.submitLinkedInVerification({
        profileUrl: serverValidation.normalizedUrl,
        ownershipConfirmed,
        reviewConsentAccepted,
      });
      if (!saveRes.ok) {
        setError(saveRes.error?.message || 'Unable to submit LinkedIn profile URL.');
        setSubmitting(false);
        return;
      }
      if (saveRes.data) setRecord(saveRes.data);
      setNotice('URL validated and submitted for manual review. Status is pending review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to validate LinkedIn URL.');
    } finally {
      setSubmitting(false);
    }
  }

  const state = record?.status || 'not_submitted';

  return (
    <ContributorShell
      title="LinkedIn verification"
      subtitle="A separate professional-profile check, not a substitute for government identity verification."
      breadcrumbs={[
        { label: 'OppSift', href: '/contributor/verification' },
        { label: 'LinkedIn verification' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading LinkedIn verification..." />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Connect your LinkedIn profile
                </h2>
                <StatusTag label={getLinkedInLabel(state)} tone={getLinkedInTone(state)} />
              </div>

              <div className="flex items-center gap-3">
                <LinkedInLogo size="lg" />
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                  Professional profile
                </div>
              </div>

              <p className="text-sm text-[#737B91] leading-relaxed">
                LinkedIn verification is separate from government identity verification. It helps confirm the professional profile you choose to share.
              </p>

              <label className="block space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                  LinkedIn profile URL
                </span>
                <input
                  type="url"
                  value={profileUrl}
                  onChange={(e) => {
                    setProfileUrl(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="https://www.linkedin.com/in/your-profile/"
                  className="w-full h-11 rounded-xl border border-[#ECECF5] bg-white px-3.5 text-sm text-[#192448] placeholder:text-[#737B91] focus:outline-2 focus:outline-[#3B63F5]"
                />
              </label>

              <div className="space-y-2 text-xs text-[#4C5570]">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ownershipConfirmed}
                    onChange={(e) => setOwnershipConfirmed(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>I confirm this public LinkedIn profile belongs to me.</span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reviewConsentAccepted}
                    onChange={(e) => setReviewConsentAccepted(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>I consent to manual consistency review of the submitted public URL.</span>
                </label>
              </div>

              <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 px-4 py-3 text-xs text-[#4C5570]">
                Only submit a profile URL you control. OppSift validates the URL format and queues it for manual review—never OAuth login or scraping.
              </div>

              {error && (
                <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700">
                  {error}
                </div>
              )}

              {notice && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">
                  {notice}
                </div>
              )}

              {record?.profileUrl && (
                <div className="text-xs text-[#737B91] flex flex-wrap items-center gap-2">
                  <span>Current submission:</span>
                  <a
                    href={record.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#0A66C2] hover:underline inline-flex items-center gap-1 break-all"
                  >
                    {record.profileUrl}
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <Button type="submit" variant="primary" size="md" loading={submitting}>
                  Validate profile URL
                </Button>
                <LinkButton to="/contributor/verification/identity" variant="secondary" size="md">
                  Back to identity verification
                </LinkButton>
              </div>
            </form>

            <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
              <h3 className="font-display text-base font-bold text-[#192448]">
                What this check does
              </h3>
              <ul className="space-y-3 text-xs font-medium text-[#192448]">
                {[
                  'Validates the profile URL format',
                  'Uses only an available real method',
                  'Keeps professional and government ID separate',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <CheckDot done />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-4 border-t border-[#ECECF5] space-y-1.5">
                <h4 className="text-xs font-bold text-[#192448]">Important distinction</h4>
                <p className="text-xs text-[#737B91] leading-relaxed">
                  A valid LinkedIn URL alone does not prove ownership. Status never shows Verified unless a review decision is recorded.
                </p>
              </div>
            </aside>
          </div>

          <p className="text-[11px] text-[#737B91]">
            LinkedIn trademark belongs to its respective owner. Display does not imply endorsement or affiliation with OppSift.
          </p>
        </div>
      )}
    </ContributorShell>
  );
}
