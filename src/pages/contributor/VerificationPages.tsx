import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FileText,
  Lock,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { DocumentCapture } from '../../components/contributor/DocumentCapture';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  IdentityEvidenceRecord,
  IdentityVerificationCase,
  LinkedInLifecycleState,
  LinkedInVerification,
} from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';
import { validateLinkedInProfileUrl } from '../../utils/validation';

const CASE_LIFECYCLE: Array<{
  state: string;
  label: string;
  description: string;
  tone: StatusTone;
}> = [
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

const LINKEDIN_LIFECYCLE: Array<{
  state: LinkedInLifecycleState;
  label: string;
  tone: StatusTone;
}> = [
  { state: 'not_submitted', label: 'Not submitted', tone: 'neutral' },
  { state: 'pending_review', label: 'Pending review', tone: 'lavender' },
  { state: 'verified', label: 'Verified', tone: 'success' },
  { state: 'rejected', label: 'Rejected', tone: 'danger' },
  { state: 'action_required', label: 'Action required', tone: 'warning' },
];

const PRIVACY_STATEMENT = [
  'OppSift does not use browser local storage or session storage for government identity photographs.',
  'Where secure evidence upload is enabled, evidence is encrypted and stored in private server-side storage.',
  'Identity evidence is accessible only through authorized server-side processes.',
  'Retention and deletion are governed by the configured policy.',
  'If encryption configuration is unavailable, secure evidence uploads remain disabled.',
];

function toneForCaseStatus(status: string): StatusTone {
  return CASE_LIFECYCLE.find((item) => item.state === status)?.tone || 'neutral';
}

function labelForCaseStatus(status: string): string {
  return CASE_LIFECYCLE.find((item) => item.state === status)?.label || status.replace(/_/g, ' ');
}

function toneForLinkedIn(state: LinkedInLifecycleState): StatusTone {
  return LINKEDIN_LIFECYCLE.find((item) => item.state === state)?.tone || 'neutral';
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
  if (side === 'selfie') return 'Live selfie';
  return side;
}

const DATA_CENTRE_LINKS = [
  { id: 'overview', label: 'Identity data overview', detail: 'Case status, assurance level and risk outcome.' },
  { id: 'categories', label: 'Data categories held', detail: 'What OppSift stores for identity verification.' },
  { id: 'retention', label: 'Retention status', detail: 'Evidence expiry and automated cleanup status.' },
  { id: 'consent', label: 'Consent records', detail: 'Consent reference recorded with your case.' },
  { id: 'deletion', label: 'Immediate identity-data deletion', detail: 'Delete identity data now. Your account stays.' },
  { id: 'receipts', label: 'Deletion receipt and history', detail: 'Receipt references for completed deletions.' },
];

function PrivacyArchitectureList() {
  return (
    <ul className="space-y-1.5 text-xs text-[#4C5570] leading-relaxed">
      {PRIVACY_STATEMENT.map((line) => (
        <li key={line} className="flex items-start gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#3B63F5] shrink-0 mt-0.5" />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

export function VerificationOverviewPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [identityCase, setIdentityCase] = useState<IdentityVerificationCase | null>(null);
  const [linkedin, setLinkedin] = useState<LinkedInVerification | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [caseRes, liRes] = await Promise.all([
      adapter.verification.getIdentityCase(),
      adapter.verification.getLinkedInVerification(),
    ]);
    setIdentityCase(caseRes.ok ? caseRes.data || null : null);
    setLinkedin(liRes.data || null);
    if (!caseRes.ok) {
      setError(caseRes.error?.message || 'Unable to load verification status.');
    } else if (!liRes.ok) {
      setError(liRes.error?.message || 'Unable to load LinkedIn verification status.');
    }
    setLoading(false);
  }, [adapter]);

  useEffect(() => {
    void load();
  }, [load]);

  const caseStatus = identityCase?.status || 'not_started';

  return (
    <ContributorShell
      title="Verification Centre"
      breadcrumbs={[{ label: 'Contributor', href: '/contributor/dashboard' }, { label: 'Verification' }]}
    >
      {loading ? (
        <LoadingState label="Loading verification records..." />
      ) : error && !identityCase && !linkedin ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#3B63F5] shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h2 className="font-display text-xl font-bold text-[#192448]">
                  Trust &amp; Compliance Verification
                </h2>
                <p className="text-sm text-[#737B91] max-w-3xl leading-relaxed">
                  Identity verification runs on OppSift&apos;s own first-party verification system. LinkedIn
                  profile verification is a separate professional-background review and is never used as
                  identity-document verification or as a login method.
                </p>
                <PrivacyArchitectureList />
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-5"
              data-testid="identity-verification-card"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4.5 h-4.5 text-[#3B63F5]" />
                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      Identity Verification
                    </h3>
                  </div>
                  <StatusTag label={labelForCaseStatus(caseStatus)} tone={toneForCaseStatus(caseStatus)} />
                </div>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  OppSift first-party identity verification. Start or resume a case, choose a supported
                  country and document, review your information, and track the status in one place. No
                  external provider session is opened.
                </p>
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#737B91] space-y-1">
                  <div>
                    <span className="font-semibold text-[#192448]">Verification system:</span> OppSift
                    Identity Verification
                  </div>
                  {identityCase ? (
                    <>
                      <div>
                        <span className="font-semibold text-[#192448]">Case reference:</span>{' '}
                        {identityCase.id.slice(0, 8).toUpperCase()}
                      </div>
                      <div>
                        <span className="font-semibold text-[#192448]">Country and document:</span>{' '}
                        {identityCase.countryCode} · {formatDocumentType(identityCase.documentType)}
                      </div>
                      <div>
                        <span className="font-semibold text-[#192448]">Last updated:</span>{' '}
                        {formatInternationalDate(identityCase.updatedAt)}
                      </div>
                    </>
                  ) : (
                    <div>A new case can be started when identity verification is required for a project.</div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <LinkButton
                  to="/contributor/verification/identity"
                  variant="primary"
                  size="sm"
                >
                  Open Identity Verification
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
                <Link
                  to="/contributor/privacy/identity"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  Open Identity Data Centre
                </Link>
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <BadgeCheck className="w-4.5 h-4.5 text-[#7143EC]" />
                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      LinkedIn Profile Verification
                    </h3>
                  </div>
                  <StatusTag
                    label={(linkedin?.status || 'not_submitted').replace(/_/g, ' ')}
                    tone={toneForLinkedIn(linkedin?.status || 'not_submitted')}
                  />
                </div>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  Professional background review only. Submit a public LinkedIn profile URL for manual
                  consistency review against your declared background. LinkedIn is not identity-document
                  verification, is not a login method, and never approves government identity verification.
                </p>
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#737B91] space-y-1">
                  <div>
                    <span className="font-semibold text-[#192448]">Submitted URL:</span>{' '}
                    {linkedin?.profileUrl ? linkedin.profileUrl : 'None submitted'}
                  </div>
                  {linkedin?.submittedAt && (
                    <div>Submitted {formatInternationalDate(linkedin.submittedAt)}</div>
                  )}
                </div>
              </div>
              <div>
                <LinkButton to="/contributor/verification/linkedin" variant="secondary" size="sm">
                  Manage LinkedIn Verification
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              </div>
            </section>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4" data-testid="identity-data-centre-card">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-[#3B63F5] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#192448]">Identity Data Centre</h3>
                <p className="text-sm text-[#737B91] mt-1">
                  Your privacy controls for identity verification. Deletion removes identity evidence and
                  extracted identity data through the OppSift backend. Your OppSift account remains active.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {DATA_CENTRE_LINKS.map((item) => (
                <Link
                  key={item.id}
                  to={`/contributor/privacy/identity#${item.id}`}
                  className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 transition-colors"
                >
                  <div className="text-sm font-semibold text-[#192448]">{item.label}</div>
                  <div className="text-xs text-[#737B91] mt-1 leading-relaxed">{item.detail}</div>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}

export function IdentityVerificationPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [consent, setConsent] = useState(false);
  const [recordCase, setRecordCase] = useState<IdentityVerificationCase | null>(null);
  const [registry, setRegistry] = useState<{ countries: any[]; profiles: any[]; supportLevels: Record<string, string> } | null>(null);
  const [countryCode, setCountryCode] = useState('GB');
  const [docType, setDocType] = useState<'passport' | 'national_id' | 'drivers_license'>('passport');
  const [givenNames, setGivenNames] = useState('');
  const [surname, setSurname] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteReceipt, setDeleteReceipt] = useState<string | null>(null);
  const [deletionReceipts, setDeletionReceipts] = useState<any[]>([]);
  const [evidence, setEvidence] = useState<IdentityEvidenceRecord[]>([]);
  const [encryptionAvailable, setEncryptionAvailable] = useState<boolean | null>(null);

  const applyCase = useCallback((c: IdentityVerificationCase | null) => {
    setRecordCase(c);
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
  }, []);

  const loadEvidence = useCallback(
    async (caseId: string) => {
      const res = await adapter.verification.listIdentityEvidence(caseId);
      if (res.ok && res.data) {
        setEvidence(res.data.records || []);
        setEncryptionAvailable(res.data.encryptionAvailable);
      } else {
        setEvidence([]);
        setEncryptionAvailable(false);
      }
    },
    [adapter],
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [caseRes, regRes, delRes] = await Promise.all([
        adapter.verification.getIdentityCase(),
        adapter.verification.getIdentityRegistry(),
        adapter.verification.listIdentityDeletions(),
      ]);
      if (cancelled) return;
      if (regRes.data) setRegistry(regRes.data);
      if (delRes.data) setDeletionReceipts(delRes.data);
      if (!caseRes.ok) {
        setError(caseRes.error?.message || 'Unable to load identity verification status.');
      } else if (caseRes.data) {
        applyCase(caseRes.data);
        await loadEvidence(caseRes.data.id);
      } else {
        setRecordCase(null);
        setEncryptionAvailable(null);
      }
      if (!cancelled) setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [adapter, applyCase, loadEvidence]);

  const profilesForSelection = (registry?.profiles || []).filter(
    (p: any) => (p.country === 'ALL' || p.country === countryCode) && p.category === docType,
  );
  const supportLevel = profilesForSelection.length
    ? Math.max(...profilesForSelection.map((p: any) => p.supportLevel))
    : 0;
  const selectedProfile = profilesForSelection[0] || null;
  const isTerminal = recordCase?.status === 'verified' || recordCase?.status === 'failed';

  async function handleCreateCase() {
    if (!consent) {
      setError('Confirm consent before starting identity verification.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    const consentReference = recordCase?.consentReference || `id-consent-v1:${new Date().toISOString()}`;
    const res = await adapter.verification.createIdentityCase(countryCode, docType, consentReference);
    setSubmitting(false);
    if (!res.ok || !res.data) {
      setError(res.error?.message || 'Unable to open the verification case.');
      return;
    }
    const resumed = Boolean(recordCase && recordCase.id === res.data.id);
    applyCase(res.data);
    setNotice(
      resumed
        ? 'Existing verification case resumed. No duplicate case was created.'
        : 'Verification case created. Complete the document capture and information review below.',
    );
    await loadEvidence(res.data.id);
  }

  async function handleSubmitExtracted(e: React.FormEvent) {
    e.preventDefault();
    if (!recordCase) {
      setError('Start a verification case first.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    const extracted = {
      givenNames,
      surname,
      documentNumber,
      dateOfBirth,
      expiryDate,
      issuingCountry: countryCode,
    };
    const corrected = { ...extracted };
    const res = await adapter.verification.submitIdentityExtracted(
      recordCase.id,
      extracted,
      corrected,
    );
    setSubmitting(false);
    if (!res.ok || !res.data) {
      setError(res.error?.message || 'Unable to submit extracted information.');
      return;
    }
    applyCase(res.data);
    setNotice(
      'Information submitted for review. You can correct and resubmit before a final decision is made.',
    );
  }

  async function refreshCaseData() {
    const [caseRes, delRes] = await Promise.all([
      adapter.verification.getIdentityCase(),
      adapter.verification.listIdentityDeletions(),
    ]);
    if (caseRes.ok) {
      applyCase(caseRes.data || null);
      if (caseRes.data) await loadEvidence(caseRes.data.id);
    }
    if (delRes.ok) setDeletionReceipts(delRes.data || []);
  }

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
    setNotice('Identity data deleted. Minimal verification status and audit records may remain.');
    await refreshCaseData();
  }

  const createLabel = !recordCase
    ? 'Start Identity Verification'
    : isTerminal
      ? 'Start New Verification Case'
      : recordCase.status === 'not_started'
        ? 'Update Case Details (Resume)'
        : 'Resume Existing Case';

  return (
    <ContributorShell
      title="Identity Verification"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification', href: '/contributor/verification' },
        { label: 'Identity' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading identity verification..." />
      ) : (
        <div className="space-y-6 max-w-4xl" data-testid="identity-verification-page">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#192448]">
                  OppSift Global Identity Verification
                </h2>
                <p className="text-sm text-[#737B91] mt-1">
                  Status: {labelForCaseStatus(recordCase?.status || 'not_started')}
                  {recordCase && (
                    <>
                      {' '}· Case {recordCase.id.slice(0, 8).toUpperCase()} · {recordCase.countryCode} ·{' '}
                      {formatDocumentType(recordCase.documentType)}
                    </>
                  )}
                </p>
              </div>
              {recordCase && (
                <StatusTag
                  label={labelForCaseStatus(recordCase.status)}
                  tone={toneForCaseStatus(recordCase.status)}
                />
              )}
            </div>
            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#192448]">Privacy architecture</p>
              <PrivacyArchitectureList />
              <p className="text-xs text-[#737B91]">
                <Link to="/contributor/privacy/identity" className="font-semibold text-[#3B63F5] hover:underline">
                  Open the Identity Data Centre
                </Link>{' '}
                to review data categories, retention, consent records, deletion and receipts.
              </p>
            </div>
            <label className="flex items-start gap-2.5 cursor-pointer text-sm text-[#192448]">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 rounded border-[#ECECF5] text-[#3B63F5]"
              />
              <span>
                I consent to OppSift processing my identity information for verification under the
                configured privacy and retention policy.
              </span>
            </label>
          </div>

          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">Country and Document Selection</h3>
            {recordCase && !isTerminal && (
              <div className="rounded-xl bg-[#F0EBFF]/50 border border-[#7143EC]/20 p-3.5 text-xs text-[#192448]">
                An identity case is already open for your account. Opening verification again resumes this
                case instead of creating a duplicate.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Issuing Country</span>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  disabled={Boolean(recordCase && !isTerminal && recordCase.status !== 'not_started')}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                >
                  {(registry?.countries || []).map((c: any) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                  {(!registry || !registry.countries?.length) && <option value="GB">United Kingdom</option>}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Document Type</span>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as any)}
                  disabled={Boolean(recordCase && !isTerminal && recordCase.status !== 'not_started')}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                >
                  <option value="passport">Passport</option>
                  <option value="national_id">National Identity Card</option>
                  <option value="drivers_license">Driver&apos;s License</option>
                </select>
              </label>
            </div>
            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1">
              <p>
                <span className="font-semibold text-[#192448]">Support level:</span> {supportLevel} —{' '}
                {registry?.supportLevels?.[supportLevel] || 'Country selectable'}
              </p>
              {selectedProfile && (
                <>
                  <p>
                    <span className="font-semibold text-[#192448]">Profile:</span>{' '}
                    {selectedProfile.profileId}
                  </p>
                  <p>
                    <span className="font-semibold text-[#192448]">Supported:</span>{' '}
                    {(selectedProfile.supportedChecks || []).join(', ') || 'none'}
                  </p>
                  <p>
                    <span className="font-semibold text-[#192448]">Unsupported:</span>{' '}
                    {(selectedProfile.unsupportedChecks || []).join(', ') || 'none'}
                  </p>
                  <p>
                    <span className="font-semibold text-[#192448]">MRZ type:</span>{' '}
                    {selectedProfile.mrzType}
                  </p>
                </>
              )}
              {!selectedProfile && (
                <p>
                  This document type is not yet profiled. It can still be submitted for manual review; it
                  is not auto-rejected.
                </p>
              )}
            </div>
            <Button type="button" variant="primary" disabled={!consent || submitting} onClick={handleCreateCase}>
              {submitting ? 'Opening case...' : createLabel}
            </Button>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#192448]">Document Photo Capture</h3>
              <p className="text-xs text-[#737B91] mt-1">
                Use your camera or upload a photo. Photos stay in page memory only and are never written to
                browser local storage or session storage.
              </p>
            </div>
            {!recordCase ? (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#737B91]">
                Start a verification case above to enable secure document photo capture.
              </div>
            ) : (
              <>
                <DocumentCapture
                  caseId={recordCase.id}
                  documentType={recordCase.documentType}
                  encryptionAvailable={encryptionAvailable === true}
                  onUploaded={refreshCaseData}
                />
                {evidence.length > 0 && (
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1.5">
                    <p className="font-semibold text-[#192448]">Uploaded evidence on this case</p>
                    {evidence.map((rec) => (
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
              </>
            )}
          </section>

          <form onSubmit={handleSubmitExtracted} className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Extracted Information Review (Manual Entry)
            </h3>
            <p className="text-xs text-[#737B91]">
              OCR is not available. Enter or correct details manually and resubmit at any time before a
              final decision.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Given Names</span>
                <input value={givenNames} onChange={(e) => setGivenNames(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Surname / Family Name</span>
                <input value={surname} onChange={(e) => setSurname(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Document Number</span>
                <input value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Date of Birth</span>
                <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Expiry Date</span>
                <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" />
              </label>
            </div>
            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/20 p-3.5 text-xs text-[#192448]">
                {notice}
              </div>
            )}
            <Button type="submit" variant="primary" disabled={submitting || !recordCase}>
              {submitting ? 'Submitting...' : 'Submit Information for Review'}
            </Button>
          </form>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-[#3B63F5] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#192448]">
                  Privacy and Identity Data Centre
                </h3>
                <p className="text-xs text-[#737B91] mt-1 leading-relaxed">
                  Deletion removes encrypted evidence, extracted identity fields and derived signals
                  through the OppSift backend. Your OppSift account remains active. Minimal receipt and
                  audit records may remain.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="secondary" disabled={deleting} onClick={handleDelete}>
                <Trash2 className="w-4 h-4" />
                {deleting ? 'Deleting...' : 'DELETE MY ID DATA NOW'}
              </Button>
              {deleteReceipt && <span className="text-xs text-[#4C5570]">Receipt: {deleteReceipt}</span>}
              <Link
                to="/contributor/privacy/identity"
                className="text-xs font-semibold text-[#3B63F5] hover:underline"
              >
                Open Identity Data Centre
              </Link>
            </div>
            {deletionReceipts.length > 0 && (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1">
                <p className="font-semibold text-[#192448]">Deletion history</p>
                {deletionReceipts.map((r: any) => (
                  <p key={r.id || r.receipt_reference}>
                    {r.receipt_reference} — {r.status} — {formatInternationalDate(r.completed_at || r.requested_at)}
                  </p>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#192448]">Verification Lifecycle States</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CASE_LIFECYCLE.map((item) => {
                const isCurrent = (recordCase?.status || 'not_started') === item.state;
                return (
                  <div
                    key={item.state}
                    className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                      isCurrent ? 'bg-[#F0EBFF]/50 border-[#7143EC]/30' : 'bg-[#F8F8FF] border-[#ECECF5]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#192448]">{item.label}</div>
                      <div className="text-xs text-[#737B91] mt-0.5">{item.description}</div>
                    </div>
                    {isCurrent && <StatusTag label="Current" tone={item.tone} />}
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

export function IdentityPrivacyCentrePage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [caseRecord, setCaseRecord] = useState<IdentityVerificationCase | null>(null);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [evidence, setEvidence] = useState<IdentityEvidenceRecord[]>([]);
  const [encryptionAvailable, setEncryptionAvailable] = useState<boolean | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteReceipt, setDeleteReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadEvidence = useCallback(
    async (caseId: string) => {
      const res = await adapter.verification.listIdentityEvidence(caseId);
      if (res.ok && res.data) {
        setEvidence(res.data.records || []);
        setEncryptionAvailable(res.data.encryptionAvailable);
      } else {
        setEncryptionAvailable(false);
      }
    },
    [adapter],
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [c, d] = await Promise.all([
        adapter.verification.getIdentityCase(),
        adapter.verification.listIdentityDeletions(),
      ]);
      if (cancelled) return;
      if (c.ok) {
        setCaseRecord(c.data || null);
        if (c.data) await loadEvidence(c.data.id);
      } else {
        setError(c.error?.message || 'Unable to load identity data.');
      }
      if (d.ok) setReceipts(d.data || []);
      if (!cancelled) setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [adapter, loadEvidence]);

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
    setNotice('Identity data deleted. Minimal verification status and audit records may remain.');
    const [c, d] = await Promise.all([
      adapter.verification.getIdentityCase(),
      adapter.verification.listIdentityDeletions(),
    ]);
    if (c.ok && c.data) {
      setCaseRecord(c.data);
      await loadEvidence(c.data.id);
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
      title="Identity Data Centre"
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
              <h2 className="font-display text-xl font-bold text-[#192448]">Identity Data Centre</h2>
              <p className="text-sm text-[#737B91] mt-1">
                Privacy controls for your OppSift identity verification data.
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
              Case status: {caseRecord ? labelForCaseStatus(caseRecord.status) : 'No case yet'} · Assurance
              level: {caseRecord?.assuranceLevel || 'none'} · Risk outcome:{' '}
              {caseRecord?.riskOutcome || 'not assessed'}
            </p>
            {caseRecord && (
              <p className="text-xs text-[#737B91]">
                Case {caseRecord.id.slice(0, 8).toUpperCase()} · {caseRecord.countryCode} ·{' '}
                {formatDocumentType(caseRecord.documentType)} · created{' '}
                {formatInternationalDate(caseRecord.createdAt)}
              </p>
            )}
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
            <p className="text-xs text-[#737B91]">
              Encrypted evidence is accessible only through authorized server-side processes. OppSift does
              not use browser local storage or session storage for government identity photographs.
            </p>
          </section>

          <section id="retention" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Retention Status</h3>
            <p className="text-xs text-[#737B91] leading-relaxed">
              Secure evidence upload is {encryptionAvailable === true ? 'enabled' : 'disabled'} in this
              environment. Where secure upload is enabled, each evidence record has an expiry of 24 hours
              after upload. Automated expiry cleanup is a separate scheduled job; it is not claimed as
              active for this deployment until verified.
            </p>
            {nextExpiry && (
              <p className="text-xs text-[#4C5570]">
                Earliest active evidence expiry: {formatInternationalDate(nextExpiry)}.
              </p>
            )}
            <p className="text-xs text-[#737B91]">
              Deletion you request below takes effect through the OppSift backend at the time of request.
              Retention and deletion follow the configured policy.
            </p>
          </section>

          <section id="consent" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Consent Records</h3>
            {caseRecord?.consentReference ? (
              <p className="text-xs text-[#4C5570]">
                Consent reference recorded with this case: <span className="font-mono-data">{caseRecord.consentReference}</span>
              </p>
            ) : (
              <p className="text-xs text-[#737B91]">
                No consent reference is recorded for the current case. Consent is recorded when you start
                a verification case.
              </p>
            )}
            <p className="text-xs text-[#737B91]">
              Non-biometric manual review is available. Biometric processing is not required for this
              flow.
            </p>
          </section>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/20 p-3.5 text-xs text-[#192448]">
              {notice}
            </div>
          )}

          <section id="deletion" className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3 scroll-mt-24">
            <h3 className="font-display text-lg font-bold text-[#192448]">Immediate Identity-Data Deletion</h3>
            <p className="text-xs text-[#737B91] leading-relaxed">
              This deletes identity evidence, extracted identity fields and derived signals. It never
              deletes your OppSift account. Minimal verification status, receipt and audit records may
              remain.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="secondary" disabled={deleting} onClick={handleDelete}>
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
  const [submitting, setSubmitting] = useState(false);
  const [record, setRecord] = useState<LinkedInVerification | null>(null);
  const [profileUrl, setProfileUrl] = useState('');
  const [ownershipConfirmed, setOwnershipConfirmed] = useState(false);
  const [reviewConsentAccepted, setReviewConsentAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await adapter.verification.getLinkedInVerification();
      if (cancelled) return;
      if (res.data) {
        setRecord(res.data);
        setProfileUrl(res.data.profileUrl);
        setOwnershipConfirmed(res.data.ownershipConfirmed);
        setReviewConsentAccepted(res.data.reviewConsentAccepted);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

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
    const res = await adapter.verification.submitLinkedInVerification({
      profileUrl: urlCheck.normalizedUrl,
      ownershipConfirmed,
      reviewConsentAccepted,
    });
    setSubmitting(false);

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
        'Submitted with status "Pending review". Submitting a profile link does not automatically grant verified status and never approves identity verification.',
      );
    }
  }

  return (
    <ContributorShell
      title="LinkedIn Profile Verification"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Verification', href: '/contributor/verification' },
        { label: 'LinkedIn' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading LinkedIn verification status..." />
      ) : (
        <div className="space-y-6 max-w-4xl">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#192448]">
                  Public LinkedIn URL Submission
                </h2>
                <p className="text-sm text-[#737B91] mt-1">
                  Professional background consistency review only. This is separate from identity-document
                  verification. It is not used for login or automated scraping.
                </p>
              </div>
              <StatusTag
                label={(record?.status || 'not_submitted').replace(/_/g, ' ')}
                tone={toneForLinkedIn(record?.status || 'not_submitted')}
              />
            </div>

            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570] flex items-start gap-2">
              <FileText className="w-4 h-4 shrink-0 mt-0.5 text-[#7143EC]" />
              <span>
                LinkedIn review never changes your government identity verification status. Manage identity
                verification separately in the Verification Centre.
              </span>
            </div>

            {record?.reviewerFeedback && (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570] space-y-1">
                <div className="font-semibold text-[#192448]">Review Note</div>
                <p>{record.reviewerFeedback}</p>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#192448]">Public LinkedIn Profile URL</span>
              <input
                type="url"
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/your-profile"
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
              />
              <span className="block text-xs text-[#737B91]">
                Must begin with https://www.linkedin.com/in/ or https://linkedin.com/in/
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
                  I confirm this public LinkedIn profile belongs to me and accurately reflects my
                  professional background.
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
                  I consent to OppSift reviewers inspecting this submitted public URL to verify consistency
                  with my profile.
                </span>
              </label>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successNotice && (
              <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/20 p-3.5 text-xs text-[#192448] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
                <span>{successNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit LinkedIn URL for Review'}
              </Button>
              {record?.profileUrl && (
                <a
                  href={record.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  Open submitted link
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </form>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#192448]">LinkedIn Review States</h3>
            <div className="flex flex-wrap gap-2.5">
              {LINKEDIN_LIFECYCLE.map((s) => (
                <div
                  key={s.state}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                    (record?.status || 'not_submitted') === s.state
                      ? 'bg-[#F0EBFF]/60 border-[#7143EC]/30 font-semibold text-[#192448]'
                      : 'bg-[#F8F8FF] border-[#ECECF5] text-[#737B91]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
