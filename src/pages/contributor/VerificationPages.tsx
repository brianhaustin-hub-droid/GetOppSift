import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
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
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import {
  DocumentKind,
  DocumentSide,
  EphemeralCapture,
  VerificationCameraStep,
  formatBytes,
  requiresBackSide,
} from '../../components/contributor/VerificationCameraStep';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { LinkedInLogo } from '../../components/logos/LinkedInLogo';
import { INTERNATIONAL_COUNTRIES } from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import { validateLinkedInVerificationDraft } from '../../services/verificationService';
import {
  IdentityEvidenceRecord,
  IdentityVerificationCase,
  LinkedInLifecycleState,
  LinkedInVerification,
} from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';
import { validateLinkedInProfileUrl } from '../../utils/validation';
import { LINKEDIN_STATUS_META, getLinkedInLabel, getLinkedInTone } from '../../utils/verificationStatus';

const IDENTITY_DATA_ROUTE = '/contributor/privacy/identity';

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

const CASE_LIFECYCLE: Array<{ state: string; label: string; description: string; tone: StatusTone }> = [
  { state: 'not_started', label: 'Not started', description: 'No identity case has been opened yet.', tone: 'neutral' },
  { state: 'data_extracted', label: 'Information submitted', description: 'Your reviewed document details were sent to OppSift for verification.', tone: 'info' },
  { state: 'structural_validated', label: 'Structural validation', description: 'Document structure and check digits passed basic validation.', tone: 'info' },
  { state: 'integrity_checked', label: 'Integrity check', description: 'Available integrity signals were checked for review.', tone: 'lavender' },
  { state: 'manual_review_required', label: 'Manual review required', description: 'An OppSift reviewer will inspect the case and can request corrections.', tone: 'warning' },
  { state: 'verified', label: 'Verified', description: 'OppSift completed the verification requirement for this case.', tone: 'success' },
  { state: 'failed', label: 'Failed', description: 'The case did not meet the verification requirement.', tone: 'danger' },
  { state: 'technical_failure', label: 'Technical failure', description: 'Processing could not complete. Start a new case or contact support.', tone: 'danger' },
  { state: 'appealed', label: 'Appealed', description: 'The case is under review after a correction or appeal.', tone: 'lavender' },
];

const PRIVACY_STATEMENT = [
  'OppSift does not use browser local storage or session storage for government identity photographs.',
  'Where secure evidence upload is enabled, evidence is encrypted and stored in private server-side storage.',
  'Identity evidence is accessible only through authorized server-side processes.',
  'Retention and deletion are governed by the configured policy.',
  'If encryption configuration is unavailable, secure evidence uploads remain disabled.',
];

function caseStatusMeta(status: string): { label: string; description: string; tone: StatusTone } {
  return (
    CASE_LIFECYCLE.find((item) => item.state === status) || {
      label: status.replace(/_/g, ' '),
      description: 'Current server-side verification status.',
      tone: 'neutral',
    }
  );
}

function formatDocumentType(doc: string): string {
  if (doc === 'passport') return 'Passport';
  if (doc === 'national_id') return 'National Identity Card';
  if (doc === 'drivers_license') return "Driver's License";
  return doc.replace(/_/g, ' ');
}

function formatSide(side: string): string {
  if (side === 'passport') return 'Passport photo page';
  if (side === 'front') return 'Front of document';
  if (side === 'back') return 'Back of document';
  if (side === 'other') return 'Other';
  return side;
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
        if (key && suspicious.test(key)) hits.push(`${storeName}:${key}`);
      }
    } catch {
      // Ignore storage access errors in restricted contexts.
    }
  }
  return hits;
}

async function captureToJpegPayload(capture: EphemeralCapture): Promise<{ dataBase64: string; fileName: string }> {
  const objectUrl = capture.objectUrl;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unable to read the captured image.'));
    image.src = objectUrl;
  });
  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error('The captured image could not be decoded. Please retake it.');
  }
  const maxDimension = 1800;
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is unavailable in this browser.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let quality = 0.9;
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 5 * 1024 * 1024) break;
    quality -= 0.15;
  }
  if (!blob) throw new Error('Unable to encode the captured image.');
  if (blob.size > 5 * 1024 * 1024) {
    throw new Error('The image exceeds the 5 MB upload limit. Retake a smaller photo.');
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return {
    dataBase64: btoa(binary),
    fileName: capture.fileName.replace(/\.[^.]+$/, '') + '.jpg',
  };
}

export function VerificationOverviewPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [identityCase, setIdentityCase] = useState<IdentityVerificationCase | null>(null);
  const [encryptionAvailable, setEncryptionAvailable] = useState<boolean | null>(null);
  const [linkedin, setLinkedin] = useState<LinkedInVerification | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [idRes, liRes] = await Promise.all([
        adapter.verification.getIdentityCaseContext(),
        adapter.verification.getLinkedInVerification(),
      ]);
      if (!idRes.ok) {
        setError(idRes.error?.message || 'Unable to load identity verification status.');
        return;
      }
      setIdentityCase(idRes.data?.case || null);
      setEncryptionAvailable(Boolean(idRes.data?.encryptionAvailable));
      setLinkedin(liRes.data || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load verification status.');
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    void load();
  }, [load]);

  const idState = identityCase?.status || 'not_started';
  const idMeta = caseStatusMeta(idState);
  const liState: LinkedInLifecycleState = linkedin?.status || 'not_submitted';
  const activeCase = Boolean(identityCase && idState !== 'verified' && idState !== 'failed');

  return (
    <ContributorShell
      title="Verification Centre"
      subtitle="Three separate tracks: OppSift identity verification, LinkedIn profile review, and your identity data controls."
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading verification records..." />
      ) : error && !identityCase && !linkedin ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="space-y-6">
          {error && (
            <div role="alert" className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
              {error}
            </div>
          )}

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#3B63F5] inline-flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#192448]">
                  One Verification Centre, Three Separate Workflows
                </h2>
                <p className="text-sm text-[#737B91] max-w-3xl leading-relaxed">
                  Identity document verification is run by OppSift's own server-side process. Public LinkedIn profile
                  review is a separate manual workflow and never changes your government identity status. Your identity
                  data controls are in the Identity & Privacy.
                </p>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* A. First-party OppSift identity verification */}
            <section
              data-testid="verification-identity-card"
              className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#3B63F5]/10 text-[#3B63F5] inline-flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold text-[#192448]">
                        OppSift Identity Verification
                      </h3>
                      <p className="text-xs text-[#737B91]">Passport, National ID, or Driver's License</p>
                    </div>
                  </div>
                  <StatusTag label={idMeta.label} tone={idMeta.tone} />
                </div>

                <p className="text-sm text-[#737B91] leading-relaxed">
                  Consent, choose your document, capture or upload images in temporary page memory, preview them, then
                  submit for review. OppSift's own backend encrypts uploaded evidence; raw images never touch browser
                  storage.
                </p>

                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1.5">
                  <div className="break-all">
                    <span className="font-semibold text-[#192448]">Current case:</span>{' '}
                    {identityCase
                      ? `${identityCase.id.slice(0, 8).toUpperCase()} · ${formatDocumentType(identityCase.documentType)} · ${identityCase.countryCode}`
                      : 'No case opened yet'}
                  </div>
                  {identityCase && (
                    <div className="text-[#737B91]">
                      Last updated {formatInternationalDate(identityCase.updatedAt)}
                    </div>
                  )}
                  {activeCase && (
                    <div className="text-[#192448]">
                      An active case exists. Starting again resumes this case instead of creating a duplicate.
                    </div>
                  )}
                  <div className="text-[#737B91]">
                    Secure evidence upload: {encryptionAvailable ? 'enabled' : 'disabled in this environment'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <LinkButton to="/contributor/verification/identity" variant="primary" size="sm">
                  {activeCase ? 'Resume Identity Verification' : 'Open Identity Verification'}
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              </div>
            </section>

            {/* B. LinkedIn professional profile verification */}
            <section
              data-testid="verification-linkedin-card"
              className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0"
            >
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
                  Voluntarily submit your public LinkedIn <code className="text-xs bg-[#F8F8FF] px-1 py-0.5 rounded border border-[#ECECF5]">/in/</code>{' '}
                  profile URL for manual review. This never substitutes for government identity verification and never
                  changes your identity verification status.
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

              <div className="flex flex-wrap items-center gap-3">
                <LinkButton to="/contributor/verification/linkedin" variant="secondary" size="sm">
                  Manage LinkedIn Verification
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              </div>
            </section>

            {/* C. Identity & Privacy and privacy controls */}
            <section
              data-testid="verification-data-centre-card"
              className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#F0EBFF] text-[#7143EC] inline-flex items-center justify-center shrink-0">
                      <Database className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold text-[#192448]">
                        Identity & Privacy
                      </h3>
                      <p className="text-xs text-[#737B91]">Your identity data and privacy controls</p>
                    </div>
                  </div>
                  <StatusTag
                    label={encryptionAvailable ? 'Upload enabled' : 'Upload disabled'}
                    tone={encryptionAvailable ? 'success' : 'neutral'}
                  />
                </div>

                <p className="text-sm text-[#737B91] leading-relaxed">
                  Inspect stored verification metadata, evidence retention status, your consent reference, and request
                  immediate identity-data deletion. Your OppSift account remains intact after identity-data deletion.
                </p>

                <ul className="space-y-1.5 text-xs text-[#4C5570] leading-relaxed">
                  {PRIVACY_STATEMENT.slice(0, 3).map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#3B63F5] shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <LinkButton to={IDENTITY_DATA_ROUTE} variant="outline" size="sm">
                  View Identity & Privacy
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              </div>
            </section>
          </div>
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

  const [caseRecord, setCaseRecord] = useState<IdentityVerificationCase | null>(null);
  const [encryptionAvailable, setEncryptionAvailable] = useState<boolean | null>(null);
  const [registry, setRegistry] = useState<{
    countries: Array<{ code: string; name: string; supportLevel?: number }>;
    profiles: Array<Record<string, unknown>>;
    supportLevels: Record<string, string>;
  } | null>(null);
  const [evidence, setEvidence] = useState<IdentityEvidenceRecord[]>([]);

  const [step, setStep] = useState<IdentityStep>('intro');
  const [consentProcessing, setConsentProcessing] = useState(false);
  const [consentPrivacy, setConsentPrivacy] = useState(false);
  const [consentResponsible, setConsentResponsible] = useState(false);
  const [consentReference, setConsentReference] = useState<string | null>(null);

  const [countrySearch, setCountrySearch] = useState('');
  const [countryCode, setCountryCode] = useState('GB');
  const [docType, setDocType] = useState<DocumentKind>('passport');

  const [activeSide, setActiveSide] = useState<DocumentSide>('front');
  const [captures, setCaptures] = useState<Partial<Record<DocumentSide, EphemeralCapture>>>({});
  const capturesRef = useRef(captures);
  capturesRef.current = captures;

  const [givenNames, setGivenNames] = useState('');
  const [surname, setSurname] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [accuracyConfirmed, setAccuracyConfirmed] = useState(false);

  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const revokeAllCaptures = useCallback(() => {
    const current = capturesRef.current;
    (['front', 'back'] as const).forEach((side) => {
      if (current[side]?.objectUrl) URL.revokeObjectURL(current[side]!.objectUrl);
    });
    setCaptures({});
  }, []);

  useEffect(() => {
    return () => {
      revokeAllCaptures();
    };
  }, [revokeAllCaptures]);

  const loadEvidence = useCallback(
    async (caseId: string) => {
      const res = await adapter.verification.listIdentityEvidence(caseId);
      if (res.ok && res.data) {
        setEvidence(res.data.records || []);
        setEncryptionAvailable(res.data.encryptionAvailable);
      } else {
        setEvidence([]);
      }
    },
    [adapter],
  );

  const applyCase = useCallback((c: IdentityVerificationCase | null) => {
    setCaseRecord(c);
    if (!c) return;
    setCountryCode(c.countryCode);
    setDocType(
      c.documentType === 'national_id' || c.documentType === 'drivers_license'
        ? c.documentType
        : 'passport',
    );
    const fields = (c.correctedFields && Object.keys(c.correctedFields).length
      ? c.correctedFields
      : c.extractedFields) as Record<string, unknown>;
    setGivenNames(typeof fields.givenNames === 'string' ? fields.givenNames : '');
    setSurname(typeof fields.surname === 'string' ? fields.surname : '');
    setDocumentNumber(typeof fields.documentNumber === 'string' ? fields.documentNumber : '');
    setDateOfBirth(typeof fields.dateOfBirth === 'string' ? fields.dateOfBirth : '');
    setExpiryDate(typeof fields.expiryDate === 'string' ? fields.expiryDate : '');
    if (c.consentReference) {
      setConsentReference(c.consentReference);
      setConsentProcessing(true);
      setConsentPrivacy(true);
      setConsentResponsible(true);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [caseRes, regRes] = await Promise.all([
        adapter.verification.getIdentityCaseContext(),
        adapter.verification.getIdentityRegistry(),
      ]);
      if (!caseRes.ok || !caseRes.data) {
        setLoadError(caseRes.error?.message || 'Unable to load identity verification.');
        return;
      }
      if (regRes.ok && regRes.data) setRegistry(regRes.data);
      setEncryptionAvailable(Boolean(caseRes.data.encryptionAvailable));
      applyCase(caseRes.data.case || null);
      if (caseRes.data.case) await loadEvidence(caseRes.data.case.id);
      else setEvidence([]);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load identity verification.');
    } finally {
      setLoading(false);
    }
  }, [adapter, applyCase, loadEvidence]);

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

  const selectedDocMeta = DOCUMENT_OPTIONS.find((d) => d.id === docType) || DOCUMENT_OPTIONS[0];
  const selectedCountryName =
    INTERNATIONAL_COUNTRIES.find((c) => c.code === countryCode)?.name || countryCode;
  const registryCountry = (registry?.countries || []).find((c) => c.code === countryCode);
  const supportLevel = registryCountry?.supportLevel;
  const needsBack = requiresBackSide(docType);
  const allSidesCaptured = Boolean(captures.front) && (!needsBack || Boolean(captures.back));
  const consentReady =
    Boolean(caseRecord?.consentReference) ||
    (consentProcessing && consentPrivacy && consentResponsible);
  const encryptionDisabled = encryptionAvailable === false;
  const sidesReady = encryptionDisabled || allSidesCaptured;
  const fieldsReady =
    givenNames.trim().length > 0 &&
    surname.trim().length > 0 &&
    documentNumber.trim().length > 0;
  const isTerminal = caseRecord?.status === 'verified' || caseRecord?.status === 'failed';
  const lockSelection = Boolean(caseRecord && !isTerminal && caseRecord.status !== 'not_started');
  const idState = caseRecord?.status || 'not_started';
  const idMeta = caseStatusMeta(idState);

  const handleCaptureSave = useCallback((capture: EphemeralCapture) => {
    setCaptures((prev) => {
      const existing = prev[capture.side];
      if (existing?.objectUrl) URL.revokeObjectURL(existing.objectUrl);
      return { ...prev, [capture.side]: capture };
    });
  }, []);

  const handleCaptureRemove = useCallback((side: DocumentSide) => {
    setCaptures((prev) => {
      const existing = prev[side];
      if (existing?.objectUrl) URL.revokeObjectURL(existing.objectUrl);
      const next = { ...prev };
      delete next[side];
      return next;
    });
  }, []);

  const handleDocTypeSelect = (nextDoc: DocumentKind) => {
    if (lockSelection) return;
    if (nextDoc !== docType) {
      revokeAllCaptures();
      setActiveSide('front');
      setDocType(nextDoc);
    }
  };

  async function handleFinalSubmit() {
    setSubmitError(null);
    setSubmitNotice(null);
    if (!consentReady) {
      setSubmitError('Confirm all consent statements before submitting.');
      return;
    }
    if (!fieldsReady) {
      setSubmitError('Enter your given names, surname, and document number before submitting.');
      return;
    }
    if (!accuracyConfirmed) {
      setSubmitError('Confirm that your document images and entered details are accurate.');
      return;
    }
    if (!sidesReady) {
      setSubmitError('Capture all required document sides before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const reference =
        consentReference ||
        caseRecord?.consentReference ||
        `id-consent-v1:${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setConsentReference(reference);

      const caseRes = await adapter.verification.createIdentityCase(countryCode, docType, reference);
      if (!caseRes.ok || !caseRes.data) {
        setSubmitError(caseRes.error?.message || 'Unable to open or resume the verification case.');
        return;
      }
      const createdCase = caseRes.data;
      const resumed = Boolean(caseRecord && caseRecord.id === createdCase.id);
      applyCase(createdCase);

      if (!encryptionDisabled) {
        const existingRes = await adapter.verification.listIdentityEvidence(createdCase.id);
        const alreadyUploaded = new Set(
          (existingRes.ok && existingRes.data ? existingRes.data.records : [])
            .filter((record) => record.deletion_status === 'active')
            .map((record) => record.side),
        );
        const requiredSides: DocumentSide[] = needsBack ? ['front', 'back'] : ['front'];
        for (const side of requiredSides) {
          const sideLabel = docType === 'passport' ? 'passport' : side;
          if (alreadyUploaded.has(sideLabel)) continue;
          const capture = captures[side];
          if (!capture) {
            setSubmitError(`Missing ${side} document image. Return to Capture to add it.`);
            return;
          }
          const payload = await captureToJpegPayload(capture);
          const uploadRes = await adapter.verification.uploadIdentityEvidence(
            createdCase.id,
            sideLabel,
            `${docType}-${side}.jpg`,
            'image/jpeg',
            payload.dataBase64,
          );
          if (!uploadRes.ok) {
            setSubmitError(
              uploadRes.error?.message ||
                'Evidence upload failed. Your case was saved, but images were not stored. Retry to resume the same case.',
            );
            return;
          }
        }
      }

      const extracted = {
        givenNames: givenNames.trim(),
        surname: surname.trim(),
        documentNumber: documentNumber.trim(),
        dateOfBirth,
        expiryDate,
        issuingCountry: countryCode,
      };
      const corrected = { ...extracted };
      const extractedRes = await adapter.verification.submitIdentityExtracted(
        createdCase.id,
        extracted,
        corrected,
      );
      if (!extractedRes.ok || !extractedRes.data) {
        setSubmitError(
          extractedRes.error?.message ||
            'Your case was saved, but the information submission failed. Retry to resume the same case.',
        );
        return;
      }

      applyCase(extractedRes.data);
      await loadEvidence(createdCase.id);
      revokeAllCaptures();
      setAccuracyConfirmed(false);
      setSubmitNotice(
        encryptionDisabled
          ? `${resumed ? 'Existing case resumed' : 'Case opened'}. Your information was submitted for review. Secure evidence upload is disabled in this environment, so document images were not uploaded.`
          : `${resumed ? 'Existing case resumed' : 'Case opened'}. Your encrypted evidence and information were submitted for review.`,
      );
      setStep('status');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the verification backend. Your submission did not complete.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const currentIdx = IDENTITY_STEPS.findIndex((s) => s.id === step);
  const resumeActiveCase = Boolean(caseRecord && idState !== 'verified' && idState !== 'failed');

  return (
    <ContributorShell
      title="Identity Verification"
      subtitle="Step-by-step document verification with temporary in-memory previews and zero browser image storage."
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification', href: '/contributor/verification' },
        { label: 'Identity' },
      ]}
      actions={
        <LinkButton to={IDENTITY_DATA_ROUTE} variant="outline" size="sm">
          <Database className="w-4 h-4" />
          Identity & Privacy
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
          <nav aria-label="Identity verification steps" className="rounded-2xl bg-white border border-[#ECECF5] p-3">
            <ol className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {IDENTITY_STEPS.map((item, idx) => {
                const isCurrent = item.id === step;
                const isCompleted = idx < currentIdx;
                const reachable = item.id === 'intro' || item.id === 'status' || idx <= currentIdx;
                return (
                  <li key={item.id} className="shrink-0">
                    <button
                      type="button"
                      disabled={!reachable}
                      onClick={() => setStep(item.id)}
                      aria-current={isCurrent ? 'step' : undefined}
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
                      This flow walks you through consent, document choice, camera or file capture, preview, review,
                      and status. OppSift runs this verification on its own backend.
                    </p>
                  </div>
                  <StatusTag label={idMeta.label} tone={idMeta.tone} />
                </div>

                {resumeActiveCase && (
                  <div className="rounded-xl bg-[#F0EBFF]/55 border border-[#7143EC]/25 p-4 text-xs text-[#192448] space-y-1">
                    <div className="font-semibold">Active case found: {caseRecord!.id.slice(0, 8).toUpperCase()}</div>
                    <p className="leading-relaxed">
                      Status: {idMeta.label}. Continuing verification resumes this case and never creates a duplicate.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                    <Lock className="w-4 h-4 text-[#3B63F5]" />
                    <div className="font-semibold text-[#192448]">Zero Browser Storage</div>
                    <p className="text-[#737B91] leading-relaxed">
                      Document images stay strictly in temporary page memory and are never written to browser storage.
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                    <Camera className="w-4 h-4 text-[#7143EC]" />
                    <div className="font-semibold text-[#192448]">Camera or Upload</div>
                    <p className="text-[#737B91] leading-relaxed">
                      Use your camera with framing guides or upload a clear JPEG, PNG, or WebP photo.
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                    <ShieldCheck className="w-4 h-4 text-[#3B63F5]" />
                    <div className="font-semibold text-[#192448]">Separate from LinkedIn</div>
                    <p className="text-[#737B91] leading-relaxed">
                      LinkedIn profile review is handled on its own page and never changes identity status.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F0EBFF]/55 border border-[#7143EC]/20 p-4 flex items-start gap-3 text-xs text-[#4C5570]">
                  <Info className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-[#192448]">Server-side handling status</div>
                    <p className="leading-relaxed">
                      {encryptionDisabled
                        ? 'Secure evidence upload is disabled in this environment. You can still submit your information for manual review, but document images cannot be uploaded.'
                        : 'Secure encrypted evidence upload is enabled. Images are uploaded only after you confirm the preview and press submit.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => setStep(caseRecord?.consentReference ? 'country' : 'consent')}
                  >
                    {resumeActiveCase ? 'Continue Verification' : 'Start Verification'}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                  {caseRecord && (
                    <Button variant="secondary" size="md" onClick={() => setStep('status')}>
                      View Current Status
                    </Button>
                  )}
                  <LinkButton to="/contributor/verification" variant="outline" size="md">
                    Back to Verification Centre
                  </LinkButton>
                </div>
              </div>
            )}

            {/* STEP 2: CONSENT */}
            {step === 'consent' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">Consent before you continue</h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Read and accept each statement. Consent is recorded with a reference on your case.
                  </p>
                </div>

                {caseRecord?.consentReference ? (
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570] space-y-1">
                    <div className="font-semibold text-[#192448]">Consent already recorded</div>
                    <p>
                      Reference: <span className="font-mono-data">{caseRecord.consentReference}</span>
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <label className="flex items-start gap-3 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentProcessing}
                        onChange={(e) => setConsentProcessing(e.target.checked)}
                        className="mt-1"
                      />
                      <span className="text-xs text-[#192448] leading-relaxed">
                        I consent to OppSift processing my identity information for verification under the configured
                        privacy and retention policy.
                      </span>
                    </label>
                    <label className="flex items-start gap-3 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentPrivacy}
                        onChange={(e) => setConsentPrivacy(e.target.checked)}
                        className="mt-1"
                      />
                      <span className="text-xs text-[#192448] leading-relaxed">
                        I understand that images stay in temporary page memory until I confirm the preview and submit,
                        and that evidence is stored encrypted in private server-side storage.
                      </span>
                    </label>
                    <label className="flex items-start gap-3 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentResponsible}
                        onChange={(e) => setConsentResponsible(e.target.checked)}
                        className="mt-1"
                      />
                      <span className="text-xs text-[#192448] leading-relaxed">
                        I confirm that I am submitting my own genuine government-issued document and that no automated
                        OCR, NFC, or biometric result is claimed in the browser.
                      </span>
                    </label>
                  </div>
                )}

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

            {/* STEP 3: COUNTRY */}
            {step === 'country' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">Select issuing country</h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    {supportLevel !== undefined
                      ? `Support level for ${selectedCountryName}: ${supportLevel} — ${
                          registry?.supportLevels?.[String(supportLevel)] || 'Country selectable'
                        }`
                      : 'Choose the country or region that issued your document.'}
                  </p>
                </div>

                {lockSelection && (
                  <div className="rounded-xl bg-[#F0EBFF]/55 border border-[#7143EC]/25 p-3.5 text-xs text-[#192448]">
                    Country and document type are locked while your active case is open. Resuming keeps the same case
                    without duplicating it.
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#192448]">Search countries</span>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#737B91] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={countrySearch}
                      onChange={(e) => setCountrySearch(e.target.value)}
                      placeholder="Search by name or code"
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] pl-9 pr-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                    />
                  </div>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {filteredCountries.map((c) => {
                    const selected = c.code === countryCode;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        disabled={lockSelection}
                        onClick={() => setCountryCode(c.code)}
                        className={`text-left rounded-xl border p-3.5 text-sm transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 ${
                          selected
                            ? 'border-[#3B63F5] bg-[#F0EBFF]/55 text-[#192448] font-semibold'
                            : 'border-[#ECECF5] bg-[#F8F8FF] text-[#4C5570] hover:border-[#3B63F5]/40'
                        }`}
                      >
                        <span>{c.name}</span>
                        <span className="ml-2 text-xs font-mono-data text-[#737B91]">{c.code}</span>
                      </button>
                    );
                  })}
                  {filteredCountries.length === 0 && (
                    <p className="text-xs text-[#737B91] p-3">No country matches your search.</p>
                  )}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="md" onClick={() => setStep('consent')}>
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                  <Button variant="primary" size="md" onClick={() => setStep('document')}>
                    Continue to Document
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 4: DOCUMENT */}
            {step === 'document' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">Select identity document</h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Supported documents for {selectedCountryName}. Unprofiled documents can still be submitted for
                    manual review.
                  </p>
                </div>

                <div className="space-y-3">
                  {DOCUMENT_OPTIONS.map((doc) => {
                    const selected = doc.id === docType;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        disabled={lockSelection}
                        onClick={() => handleDocTypeSelect(doc.id)}
                        className={`w-full text-left rounded-2xl border p-4 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 ${
                          selected
                            ? 'border-[#3B63F5] bg-[#F0EBFF]/55'
                            : 'border-[#ECECF5] bg-[#F8F8FF] hover:border-[#3B63F5]/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-[#192448]">{doc.title}</span>
                          <span className="text-xs text-[#737B91]">{doc.sides}</span>
                        </div>
                        <p className="text-xs text-[#737B91] mt-1 leading-relaxed">{doc.description}</p>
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

                <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3">
                  <div className="text-xs font-semibold text-[#192448]">How to get your document accepted</div>
                  <ul className="space-y-2 text-xs text-[#4C5570] list-decimal list-inside">
                    <li>Use the original physical document.</li>
                    <li>Ensure the document is valid and not expired where required.</li>
                    <li>Make sure all four corners are visible.</li>
                    <li>Use even lighting.</li>
                    <li>Avoid glare, flash reflections and strong shadows.</li>
                    <li>Keep your fingers away from printed information.</li>
                    <li>Hold the phone steady.</li>
                    <li>Position the document on a plain contrasting background.</li>
                    <li>Make sure text and security-readable areas are not cropped.</li>
                    <li>Capture the correct front and back sides.</li>
                    <li>Do not cover the machine-readable zone on supported passports.</li>
                    <li>Do not submit screenshots, altered images, photocopies or edited document pictures.</li>
                    <li>Do not use filters or image enhancements that alter the document.</li>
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
                      setStep(encryptionDisabled ? 'review' : 'capture');
                    }}
                  >
                    {encryptionDisabled ? 'Continue to Information Review' : 'Continue to Capture'}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 6: CAMERA & FILE UPLOAD CAPTURE */}
            {step === 'capture' && (
              <div className="space-y-4">
                {encryptionDisabled ? (
                  <>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 leading-relaxed">
                      Secure evidence upload is disabled in this environment. Document capture and upload are not
                      available. You can still submit your information for manual review.
                    </div>
                    <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                      <Button variant="secondary" size="md" onClick={() => setStep('instructions')}>
                        <ArrowLeft className="w-4 h-4" />
                        Back
                      </Button>
                      <Button variant="primary" size="md" onClick={() => setStep('review')}>
                        Continue to Information Review
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </>
                ) : (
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
              </div>
            )}

            {/* STEP 7: PREVIEW */}
            {step === 'preview' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Preview captured document images
                  </h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Inspect sharpness, glare, and visible corners before continuing. Nothing has been uploaded yet.
                  </p>
                </div>

                {encryptionDisabled ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 leading-relaxed">
                    Secure evidence upload is disabled, so there are no images to preview. Continue to information
                    review to submit your details manually.
                  </div>
                ) : (
                  <div className={`grid grid-cols-1 ${needsBack ? 'md:grid-cols-2' : ''} gap-4`}>
                    {(['front', ...(needsBack ? ['back'] : [])] as DocumentSide[]).map((side) => {
                      const item = captures[side];
                      const aspect = docType === 'passport' ? 'aspect-[1.42/1]' : 'aspect-[1.586/1]';
                      return (
                        <div key={side} className="rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 space-y-3">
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
                              <div
                                className={`relative w-full ${aspect} rounded-xl overflow-hidden bg-white border border-[#ECECF5]`}
                              >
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
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
                  <Button variant="secondary" size="md" onClick={() => setStep('capture')}>
                    <ArrowLeft className="w-4 h-4" />
                    Back to Capture
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    disabled={!sidesReady}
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
                    Review &amp; submit your verification
                  </h2>
                  <p className="text-sm text-[#737B91] mt-1">
                    Images are uploaded and your case is submitted only when you confirm below. OCR is not available, so
                    enter the details exactly as they appear on your document.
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
                      {encryptionDisabled
                        ? 'Upload disabled — no images will be sent'
                        : needsBack
                          ? `${captures.front ? 'Front' : 'Missing front'} · ${captures.back ? 'Back' : 'Missing back'}`
                          : captures.front
                            ? 'Front page'
                            : 'Missing front page'}
                    </span>
                  </div>
                  <div className="p-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#737B91]">Consent</span>
                    <span className="font-semibold text-[#192448]">
                      {consentReady ? 'Confirmed' : 'Incomplete'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-[#192448]">Given Names</span>
                    <input
                      value={givenNames}
                      onChange={(e) => setGivenNames(e.target.value)}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-[#192448]">Surname / Family Name</span>
                    <input
                      value={surname}
                      onChange={(e) => setSurname(e.target.value)}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-[#192448]">Document Number</span>
                    <input
                      value={documentNumber}
                      onChange={(e) => setDocumentNumber(e.target.value)}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-[#192448]">Date of Birth</span>
                    <input
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-[#192448]">Expiry Date</span>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                    />
                  </label>
                </div>

                <label className="flex items-start gap-3 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accuracyConfirmed}
                    onChange={(e) => setAccuracyConfirmed(e.target.checked)}
                    className="mt-1"
                  />
                  <span className="text-xs text-[#192448] leading-relaxed">
                    I confirm that the document images and information above are accurate. I understand that uploading
                    sends my images to OppSift's encrypted private evidence storage for manual review.
                  </span>
                </label>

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
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={submitting}
                    onClick={() => setStep(encryptionDisabled ? 'instructions' : 'preview')}
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    loading={submitting}
                    disabled={
                      submitting || !consentReady || !fieldsReady || !accuracyConfirmed || !sidesReady
                    }
                    onClick={() => void handleFinalSubmit()}
                  >
                    {submitting ? 'Submitting...' : 'Confirm & Submit for Review'}
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 9: STATUS */}
            {step === 'status' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#192448]">
                      Identity Verification Status
                    </h2>
                    <p className="text-sm text-[#737B91] mt-1">{idMeta.description}</p>
                  </div>
                  <StatusTag label={idMeta.label} tone={idMeta.tone} />
                </div>

                {submitNotice && (
                  <div
                    role="status"
                    className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/25 p-4 text-xs text-[#192448] leading-relaxed"
                  >
                    {submitNotice}
                  </div>
                )}

                <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 sm:p-5 space-y-2 text-xs text-[#4C5570]">
                  <div>
                    <strong className="text-[#192448]">Case reference:</strong>{' '}
                    {caseRecord ? caseRecord.id.slice(0, 8).toUpperCase() : 'No case yet'}
                  </div>
                  <div>
                    <strong className="text-[#192448]">Country / Document:</strong>{' '}
                    {caseRecord
                      ? `${caseRecord.countryCode} · ${formatDocumentType(caseRecord.documentType)}`
                      : 'Not selected'}
                  </div>
                  <div>
                    <strong className="text-[#192448]">Assurance level:</strong>{' '}
                    {caseRecord?.assuranceLevel || 'none'}
                  </div>
                  <div>
                    <strong className="text-[#192448]">Risk outcome:</strong>{' '}
                    {caseRecord?.riskOutcome || 'not assessed'}
                  </div>
                  <div>
                    <strong className="text-[#192448]">Consent reference:</strong>{' '}
                    {caseRecord?.consentReference || 'not recorded'}
                  </div>
                  <div>
                    <strong className="text-[#192448]">Encrypted evidence on file:</strong>{' '}
                    {evidence.filter((item) => item.deletion_status === 'active').length} active record
                    {evidence.filter((item) => item.deletion_status === 'active').length === 1 ? '' : 's'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#ECECF5]">
                  {resumeActiveCase && (
                    <Button variant="primary" size="sm" onClick={() => setStep('review')}>
                      Update Information
                    </Button>
                  )}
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
                  <LinkButton to={IDENTITY_DATA_ROUTE} variant="outline" size="sm">
                    Identity & Privacy
                  </LinkButton>
                  <LinkButton to="/contributor/verification" variant="outline" size="sm">
                    Back to Verification Centre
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
  const [caseRecord, setCaseRecord] = useState<IdentityVerificationCase | null>(null);
  const [receipts, setReceipts] = useState<Array<Record<string, unknown>>>([]);
  const [evidence, setEvidence] = useState<IdentityEvidenceRecord[]>([]);
  const [encryptionAvailable, setEncryptionAvailable] = useState<boolean | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteReceipt, setDeleteReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [browserHits, setBrowserHits] = useState<string[]>([]);

  const loadEvidence = useCallback(
    async (caseId: string) => {
      const res = await adapter.verification.listIdentityEvidence(caseId);
      if (res.ok && res.data) {
        setEvidence(res.data.records || []);
        setEncryptionAvailable(res.data.encryptionAvailable);
      } else {
        setEvidence([]);
      }
    },
    [adapter],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [ctx, d] = await Promise.all([
      adapter.verification.getIdentityCaseContext(),
      adapter.verification.listIdentityDeletions(),
    ]);
    if (!ctx.ok || !ctx.data) {
      setError(ctx.error?.message || 'Unable to load identity data.');
    } else {
      setCaseRecord(ctx.data.case || null);
      setEncryptionAvailable(Boolean(ctx.data.encryptionAvailable));
      if (ctx.data.case) await loadEvidence(ctx.data.case.id);
      else setEvidence([]);
    }
    if (d.ok) setReceipts(d.data || []);
    setBrowserHits(scanBrowserStorageForIdentityKeys());
    setLoading(false);
  }, [adapter, loadEvidence]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!loading && window.location.hash) {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading]);

  async function handleDelete() {
    if (
      !window.confirm(
        'DELETE MY IDENTITY DATA NOW? This removes identity evidence and extracted identity fields. Your OppSift account remains.',
      )
    ) {
      return;
    }
    setDeleting(true);
    setError(null);
    setNotice(null);
    const res = await adapter.verification.deleteIdentityData();
    setDeleting(false);
    if (!res.ok) {
      setError(res.error?.message || 'Unable to delete identity data.');
      return;
    }
    setDeleteReceipt(res.data?.receiptReference || 'deleted');
    setNotice('Identity data deleted. Minimal verification status and audit records may remain; your account remains active.');
    const [ctx, d] = await Promise.all([
      adapter.verification.getIdentityCaseContext(),
      adapter.verification.listIdentityDeletions(),
    ]);
    if (ctx.ok && ctx.data) {
      setCaseRecord(ctx.data.case || null);
      setEncryptionAvailable(Boolean(ctx.data.encryptionAvailable));
      if (ctx.data.case) await loadEvidence(ctx.data.case.id);
      else setEvidence([]);
    } else {
      setCaseRecord(null);
      setEvidence([]);
    }
    if (d.ok) setReceipts(d.data || []);
  }

  const activeEvidence = evidence.filter((e) => e.deletion_status === 'active');
  const nextExpiry = activeEvidence
    .map((e) => e.expires_at)
    .filter(Boolean)
    .sort()[0];

  return (
    <ContributorShell
      title="Identity & Privacy"
      subtitle="Privacy controls for your OppSift identity verification data."
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification', href: '/contributor/verification' },
        { label: 'Identity Data' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading identity data controls..." />
      ) : (
        <div className="space-y-6 max-w-4xl" data-testid="identity-data-centre">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#192448]">Identity & Privacy</h2>
              <p className="text-sm text-[#737B91] mt-1">
                Inspect stored identity metadata, consent, retention, and deletion controls.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <LinkButton to="/contributor/verification" variant="secondary" size="sm">
                Back to Verification Centre
              </LinkButton>
              <LinkButton to="/contributor/verification/identity" variant="primary" size="sm">
                Open Identity Verification
              </LinkButton>
            </div>
          </div>

          <section id="overview" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Identity Data Overview</h3>
            <p className="text-sm text-[#737B91]">
              Case status: {caseRecord ? caseStatusMeta(caseRecord.status).label : 'No case yet'} · Assurance level:{' '}
              {caseRecord?.assuranceLevel || 'none'} · Risk outcome: {caseRecord?.riskOutcome || 'not assessed'}
            </p>
            {caseRecord && (
              <p className="text-xs text-[#737B91]">
                Case {caseRecord.id.slice(0, 8).toUpperCase()} · {caseRecord.countryCode} ·{' '}
                {formatDocumentType(caseRecord.documentType)} · created{' '}
                {formatInternationalDate(caseRecord.createdAt)}
              </p>
            )}
            <p
              className={`text-xs font-medium ${
                browserHits.length === 0 ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {browserHits.length === 0
                ? 'Browser storage scan: 0 identity document keys found in localStorage / sessionStorage.'
                : `${browserHits.length} matching key(s) detected in browser storage: ${browserHits.join(', ')}`}
            </p>
          </section>

          <section id="categories" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Data Categories Held</h3>
            <ul className="space-y-1.5 text-xs text-[#4C5570] leading-relaxed">
              <li>• Identity verification case record: country, document type, status and assurance level.</li>
              <li>• Extracted and corrected identity fields that you entered or reviewed for the case.</li>
              <li>• Verification risk signals derived from checks on the case.</li>
              <li>
                • Encrypted evidence records: {activeEvidence.length} active uploaded file
                {activeEvidence.length === 1 ? '' : 's'} in private server-side storage.
              </li>
              <li>• Reviewer decisions and deletion receipts with minimal audit records.</li>
            </ul>
            {activeEvidence.length > 0 && (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1.5">
                {activeEvidence.map((rec) => (
                  <div key={rec.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {formatSide(rec.side)} · {rec.content_type} ·{' '}
                      {Math.max(1, Math.round(rec.size_bytes / 1024))} KB
                    </span>
                    <span>
                      {rec.encryption_status === 'aes256gcm' ? 'Encrypted' : 'Not encrypted'} · expires{' '}
                      {formatInternationalDate(rec.expires_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-[#737B91]">
              Encrypted evidence is accessible only through authorized server-side processes. OppSift does not use
              browser local storage or session storage for government identity photographs.
            </p>
          </section>

          <section id="retention" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Retention Status</h3>
            <p className="text-xs text-[#737B91] leading-relaxed">
              Secure evidence upload is {encryptionAvailable === true ? 'enabled' : 'disabled'} in this environment.
              Where secure upload is enabled, each evidence record has an expiry of 24 hours after upload. Automated
              expiry cleanup is a separate scheduled job; it is not claimed as active for this deployment until
              verified.
            </p>
            {nextExpiry && (
              <p className="text-xs text-[#4C5570]">
                Earliest active evidence expiry: {formatInternationalDate(nextExpiry)}.
              </p>
            )}
            <p className="text-xs text-[#737B91]">
              Deletion you request below takes effect through the OppSift backend at the time of request. Retention and
              deletion follow the configured policy.
            </p>
          </section>

          <section id="consent" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Consent Records</h3>
            {caseRecord?.consentReference ? (
              <p className="text-xs text-[#4C5570]">
                Consent reference recorded with this case:{' '}
                <span className="font-mono-data">{caseRecord.consentReference}</span>
              </p>
            ) : (
              <p className="text-xs text-[#737B91]">
                No consent reference is recorded for the current case. Consent is recorded when you start a
                verification case.
              </p>
            )}
            <p className="text-xs text-[#737B91]">
              Non-biometric manual review is available. Biometric processing is not required for this flow.
            </p>
          </section>

          {error && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">
              {error}
            </div>
          )}
          {notice && (
            <div role="status" className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/20 p-3.5 text-xs text-[#192448]">
              {notice}
            </div>
          )}

          <section id="deletion" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Immediate Identity-Data Deletion</h3>
            <p className="text-xs text-[#737B91] leading-relaxed">
              This deletes identity evidence, extracted identity fields and derived signals. It never deletes your
              OppSift account. Minimal verification status, receipt and audit records may remain.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="secondary" disabled={deleting} onClick={() => void handleDelete()}>
                <Trash2 className="w-4 h-4" />
                {deleting ? 'Deleting...' : 'DELETE MY ID DATA NOW'}
              </Button>
              {deleteReceipt && <span className="text-xs text-[#4C5570]">Receipt: {deleteReceipt}</span>}
            </div>
          </section>

          <section id="receipts" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Deletion Receipt and History</h3>
            {receipts.length === 0 ? (
              <p className="text-xs text-[#737B91]">No identity-data deletion receipts yet.</p>
            ) : (
              receipts.map((r: any) => (
                <p key={r.id || r.receipt_reference} className="text-xs text-[#4C5570]">
                  {r.receipt_reference} — {r.status} —{' '}
                  {formatInternationalDate(r.completed_at || r.requested_at)}
                </p>
              ))
            )}
          </section>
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
