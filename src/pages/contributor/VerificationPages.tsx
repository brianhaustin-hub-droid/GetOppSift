import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { INTERNATIONAL_COUNTRIES } from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  ContributorVerification,
  IdentityVerificationLifecycleState,
  IdentityVerificationCase,
  LinkedInLifecycleState,
  LinkedInVerification,
} from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';
import { validateLinkedInProfileUrl } from '../../utils/validation';

const IDENTITY_LIFECYCLE: Array<{
  state: IdentityVerificationLifecycleState;
  label: string;
  description: string;
  tone: StatusTone;
}> = [
  { state: 'not_started', label: 'Not started', description: 'Verification session has not been initiated.', tone: 'neutral' },
  { state: 'action_required', label: 'Action required', description: 'Additional detail or resubmission requested by provider.', tone: 'warning' },
  { state: 'verification_initiated', label: 'Verification initiated', description: 'Provider handoff session created.', tone: 'info' },
  { state: 'pending', label: 'Pending', description: 'Awaiting completion in provider workflow.', tone: 'info' },
  { state: 'under_review', label: 'Under review', description: 'Submitted session under automated or compliance review.', tone: 'lavender' },
  { state: 'verified', label: 'Verified', description: 'Identity requirement satisfied.', tone: 'success' },
  { state: 'failed', label: 'Failed', description: 'Verification did not pass provider checks.', tone: 'danger' },
  { state: 'manual_review_required', label: 'Manual review required', description: 'Queued for specialist compliance inspection.', tone: 'warning' },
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

function toneForIdentity(state: IdentityVerificationLifecycleState): StatusTone {
  return IDENTITY_LIFECYCLE.find((item) => item.state === state)?.tone || 'neutral';
}

function toneForLinkedIn(state: LinkedInLifecycleState): StatusTone {
  return LINKEDIN_LIFECYCLE.find((item) => item.state === state)?.tone || 'neutral';
}

export function VerificationOverviewPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<ContributorVerification | null>(null);
  const [linkedin, setLinkedin] = useState<LinkedInVerification | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [idRes, liRes] = await Promise.all([
          adapter.verification.getIdentityVerification(),
          adapter.verification.getLinkedInVerification(),
        ]);
        if (cancelled) return;
        setIdentity(idRes.data || null);
        setLinkedin(liRes.data || null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load verification status.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  return (
    <ContributorShell
      title="Verification Centre"
      breadcrumbs={[{ label: 'Contributor', href: '/contributor/dashboard' }, { label: 'Verification' }]}
    >
      {loading ? (
        <LoadingState label="Loading verification records..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#3B63F5] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-[#192448]">
                  Trust & Compliance Verification
                </h2>
                <p className="text-sm text-[#737B91] max-w-3xl leading-relaxed">
                  Certain specialist AI training projects require verified identity or professional background review. OppSift never stores raw government identity photographs in browser storage and never uses LinkedIn as a login mechanism.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4.5 h-4.5 text-[#3B63F5]" />
                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      Identity Verification
                    </h3>
                  </div>
                  <StatusTag
                    label={(identity?.status || 'not_started').replace(/_/g, ' ')}
                    tone={toneForIdentity(identity?.status || 'not_started')}
                  />
                </div>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  Handled through an authorized external verification partner. Document images are never saved in OppSift frontend storage.
                </p>
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#737B91] space-y-1">
                  <div>
                    <span className="font-semibold text-[#192448]">Verification partner:</span>{' '}
                    {identity?.providerName || 'Authorized compliance partner (on demand)'}
                  </div>
                  {identity?.reviewerMessage && (
                    <div>{identity.reviewerMessage}</div>
                  )}
                </div>
              </div>
              <div>
                <LinkButton to="/contributor/verification/identity" variant="primary" size="sm">
                  Open Identity Verification
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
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
                  Submit your public LinkedIn profile URL for manual consistency review against your declared background. Submitting a URL moves status to pending review and never auto-verifies.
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
      if (caseRes.data) setRecordCase(caseRes.data);
      if (regRes.data) setRegistry(regRes.data);
      if (delRes.data) setDeletionReceipts(delRes.data);
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  const profilesForSelection = (registry?.profiles || []).filter(
    (p: any) => (p.country === 'ALL' || p.country === countryCode) && p.category === docType,
  );
  const supportLevel = profilesForSelection.length
    ? Math.max(...profilesForSelection.map((p: any) => p.supportLevel))
    : 0;
  const selectedProfile = profilesForSelection[0] || null;

  async function handleCreateCase() {
    setSubmitting(true);
    setError(null);
    const res = await adapter.verification.createIdentityCase(countryCode, docType);
    setSubmitting(false);
    if (!res.ok || !res.data) {
      setError(res.error?.message || 'Unable to create verification case.');
      return;
    }
    setRecordCase(res.data);
    setNotice('Verification case created. Complete the information review below.');
  }

  async function handleSubmitExtracted(e: React.FormEvent) {
    e.preventDefault();
    if (!recordCase) {
      setError('Create a verification case first.');
      return;
    }
    setSubmitting(true);
    setError(null);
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
    setRecordCase(res.data);
    setNotice('Information submitted for review. You can correct and resubmit before a decision is made.');
  }

  async function handleDelete() {
    if (!window.confirm('DELETE MY ID DATA NOW? This removes identity evidence and extracted identity fields. Your OppSift account remains.')) return;
    setDeleting(true);
    setError(null);
    const res = await adapter.verification.deleteIdentityData();
    setDeleting(false);
    if (!res.ok) {
      setError(res.error?.message || 'Unable to delete identity data.');
      return;
    }
    setDeleteReceipt(res.data?.receiptReference || 'deleted');
    setNotice('Identity data deleted. Minimal verification status and audit records may remain.');
    const [caseRes, delRes] = await Promise.all([
      adapter.verification.getIdentityCase(),
      adapter.verification.listIdentityDeletions(),
    ]);
    if (caseRes.data) setRecordCase(caseRes.data);
    if (delRes.data) setDeletionReceipts(delRes.data);
  }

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
        <div className="space-y-6 max-w-4xl">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#192448]">OppSift Global Identity Verification</h2>
                <p className="text-sm text-[#737B91] mt-1">Status: {recordCase?.status || 'not_started'}</p>
              </div>
              {recordCase && <StatusTag label={recordCase.status.replace(/_/g, ' ')} tone="lavender" />}
            </div>
            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570] space-y-1">
              <p><span className="font-semibold text-[#192448]">Privacy:</span> No raw ID images are stored in browser storage. Evidence upload is disabled until secure encryption is configured. OCR is not available; please enter details manually.</p>
              <p><span className="font-semibold text-[#192448]">Consent:</span> You must consent before creating a case.</p>
            </div>
            <label className="flex items-start gap-2.5 cursor-pointer text-sm text-[#192448]">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 rounded border-[#ECECF5] text-[#3B63F5]" />
              <span>I consent to OppSift processing my identity information for verification, under the stated privacy and retention terms.</span>
            </label>
          </div>

          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">Country and Document Selection</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Issuing Country</span>
                <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]">
                  {(registry?.countries || []).map((c: any) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                  {(!registry || !registry.countries?.length) && <option value="GB">United Kingdom</option>}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Document Type</span>
                <select value={docType} onChange={(e) => setDocType(e.target.value as any)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]">
                  <option value="passport">Passport</option>
                  <option value="national_id">National Identity Card</option>
                  <option value="drivers_license">Driver's License</option>
                </select>
              </label>
            </div>
            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1">
              <p><span className="font-semibold text-[#192448]">Support level:</span> {supportLevel} — {registry?.supportLevels?.[supportLevel] || 'Country selectable'}</p>
              {selectedProfile && (
                <>
                  <p><span className="font-semibold text-[#192448]">Profile:</span> {selectedProfile.profileId}</p>
                  <p><span className="font-semibold text-[#192448]">Supported:</span> {(selectedProfile.supportedChecks || []).join(', ') || 'none'}</p>
                  <p><span className="font-semibold text-[#192448]">Unsupported:</span> {(selectedProfile.unsupportedChecks || []).join(', ') || 'none'}</p>
                  <p><span className="font-semibold text-[#192448]">MRZ type:</span> {selectedProfile.mrzType}</p>
                </>
              )}
              {!selectedProfile && <p>This document type is not yet profiled. It can still be submitted for manual review; it is not auto-rejected.</p>}
            </div>
            <Button type="button" variant="primary" disabled={!consent || submitting} onClick={handleCreateCase}>
              {submitting ? 'Creating...' : 'Create / Update Verification Case'}
            </Button>
          </div>

          <form onSubmit={handleSubmitExtracted} className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">Extracted Information Review (Manual Entry)</h3>
            <p className="text-xs text-[#737B91]">OCR is unavailable. Enter details manually. You can correct and resubmit.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5"><span className="text-xs font-semibold text-[#192448]">Given Names</span><input value={givenNames} onChange={(e) => setGivenNames(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" /></label>
              <label className="block space-y-1.5"><span className="text-xs font-semibold text-[#192448]">Surname / Family Name</span><input value={surname} onChange={(e) => setSurname(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" /></label>
              <label className="block space-y-1.5"><span className="text-xs font-semibold text-[#192448]">Document Number</span><input value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" /></label>
              <label className="block space-y-1.5"><span className="text-xs font-semibold text-[#192448]">Date of Birth</span><input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" /></label>
              <label className="block space-y-1.5"><span className="text-xs font-semibold text-[#192448]">Expiry Date</span><input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]" /></label>
            </div>
            {error && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /><span>{error}</span></div>}
            {notice && <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/20 p-3.5 text-xs text-[#192448]">{notice}</div>}
            <Button type="submit" variant="primary" disabled={submitting || !recordCase}>
              {submitting ? 'Submitting...' : 'Submit Information for Review'}
            </Button>
          </form>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">Privacy and Identity Data Centre</h3>
            <p className="text-xs text-[#737B91] leading-relaxed">Encrypted evidence exists only if configured and stored. You can delete your identity data now. Minimal receipt/audit data may remain.</p>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="secondary" disabled={deleting} onClick={handleDelete}>
                {deleting ? 'Deleting...' : 'DELETE MY ID DATA NOW'}
              </Button>
              {deleteReceipt && <span className="text-xs text-[#4C5570]">Receipt: {deleteReceipt}</span>}
            </div>
            {deletionReceipts.length > 0 && (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570] space-y-1">
                <p className="font-semibold text-[#192448]">Deletion history</p>
                {deletionReceipts.map((r: any) => (
                  <p key={r.id || r.receipt_reference}>{r.receipt_reference} — {r.status} — {r.completed_at || r.requested_at}</p>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#192448]">Verification Lifecycle States</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {IDENTITY_LIFECYCLE.map((item) => {
                const isCurrent = (recordCase?.status || 'not_started') === item.state;
                return (
                  <div key={item.state} className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${isCurrent ? 'bg-[#F0EBFF]/50 border-[#7143EC]/30' : 'bg-[#F8F8FF] border-[#ECECF5]'}`}>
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
  const [deleting, setDeleting] = useState(false);
  const [deleteReceipt, setDeleteReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [c, d] = await Promise.all([
        adapter.verification.getIdentityCase(),
        adapter.verification.listIdentityDeletions(),
      ]);
      if (cancelled) return;
      if (c.data) setCaseRecord(c.data);
      if (d.data) setReceipts(d.data);
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [adapter]);

  async function handleDelete() {
    if (!window.confirm('DELETE MY ID DATA NOW? This removes identity evidence and extracted identity fields. Your OppSift account remains.')) return;
    setDeleting(true);
    setError(null);
    const res = await adapter.verification.deleteIdentityData();
    setDeleting(false);
    if (!res.ok) { setError(res.error?.message || 'Unable to delete identity data.'); return; }
    setDeleteReceipt(res.data?.receiptReference || 'deleted');
    setNotice('Identity data deleted. Minimal verification status and audit records may remain.');
    const [c, d] = await Promise.all([adapter.verification.getIdentityCase(), adapter.verification.listIdentityDeletions()]);
    if (c.data) setCaseRecord(c.data);
    if (d.data) setReceipts(d.data);
  }

  return (
    <ContributorShell title="Identity Data Centre" breadcrumbs={[{ label: 'Contributor', href: '/contributor/dashboard' }, { label: 'Privacy', href: '/contributor/settings/privacy' }, { label: 'Identity Data' }]}>
      {loading ? <LoadingState label="Loading identity data controls..." /> : (
        <div className="space-y-6 max-w-4xl">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h2 className="font-display text-xl font-bold text-[#192448]">Identity Data Controls</h2>
            <p className="text-sm text-[#737B91]">Case status: {caseRecord?.status || 'none'}. Assurance: {caseRecord?.assuranceLevel || 'none'}.</p>
            <p className="text-xs text-[#737B91]">Categories held: identity verification case, risk signals, extracted fields (cleared on deletion), evidence records (deleted on request). Encryption applies when configured.</p>
            <p className="text-xs text-[#737B91]">Retention: temporary evidence up to 24 hours where configured. Automated cleanup is documented and may require scheduler activation.</p>
          </div>
          {error && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">{error}</div>}
          {notice && <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/20 p-3.5 text-xs text-[#192448]">{notice}</div>}
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#192448]">Data Rights</h3>
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="secondary" disabled={deleting} onClick={handleDelete}>
                {deleting ? 'Deleting...' : 'DELETE MY ID DATA NOW'}
              </Button>
              {deleteReceipt && <span className="text-xs text-[#4C5570]">Receipt: {deleteReceipt}</span>}
            </div>
          </div>
          {receipts.length > 0 && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2">
              <h3 className="font-display text-lg font-bold text-[#192448]">Deletion History</h3>
              {receipts.map((r: any) => (
                <p key={r.id || r.receipt_reference} className="text-xs text-[#4C5570]">{r.receipt_reference} — {r.status} — {r.completed_at || r.requested_at}</p>
              ))}
            </div>
          )}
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
        'Submitted with status "Pending review". Submitting a profile link does not automatically grant verified status.',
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
                  Optional or project-requested background consistency review. Not used for login or automated scraping.
                </p>
              </div>
              <StatusTag
                label={(record?.status || 'not_submitted').replace(/_/g, ' ')}
                tone={toneForLinkedIn(record?.status || 'not_submitted')}
              />
            </div>

            {record?.reviewerFeedback && (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570] space-y-1">
                <div className="font-semibold text-[#192448]">Review Note</div>
                <p>{record.reviewerFeedback}</p>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5"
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
            <h3 className="font-display text-base font-bold text-[#192448]">
              LinkedIn Review States
            </h3>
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
