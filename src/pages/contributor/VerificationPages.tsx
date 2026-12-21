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
  const [record, setRecord] = useState<ContributorVerification | null>(null);
  const [countryCode, setCountryCode] = useState('GB');
  const [docType, setDocType] = useState<'passport' | 'national_id' | 'drivers_license'>('passport');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteReceipt, setDeleteReceipt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await adapter.verification.getIdentityVerification();
      if (cancelled) return;
      if (res.data) {
        setRecord(res.data);
        if (res.data.countryCode) setCountryCode(res.data.countryCode);
        if (res.data.selectedDocumentType) setDocType(res.data.selectedDocumentType);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  async function handleInitiate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    setError(null);
    const res = await adapter.verification.initiateIdentitySession(countryCode, docType);
    setSubmitting(false);
    if (!res.ok) {
      setError(
        res.error?.message ||
          'Identity verification sessions are currently unavailable for your account.',
      );
      return;
    }
    if (res.data) {
      setRecord(res.data);
      setNotice(
        res.data.reviewerMessage ||
          'Selection saved in preview memory. Real government ID verification requires a live provider session.',
      );
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    const res = await adapter.verification.deleteIdentityData();
    setDeleting(false);
    if (!res.ok) {
      setError(res.error?.message || 'Unable to delete identity data.');
      return;
    }
    setDeleteReceipt(res.data?.receiptReference || 'deleted');
    setNotice('Identity data deleted. Minimal verification status may remain.');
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
        <LoadingState label="Loading identity verification status..." />
      ) : (
        <div className="space-y-6 max-w-4xl">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#192448]">
                  OppSift Global Identity Verification
                </h2>
                <p className="text-sm text-[#737B91] mt-1">
                  Verification partner: {record?.providerName || 'Authorized partner session'}
                </p>
              </div>
              <StatusTag
                label={(record?.status || 'not_started').replace(/_/g, ' ')}
                tone={toneForIdentity(record?.status || 'not_started')}
              />
            </div>

            <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/20 p-4 flex items-start gap-3 text-sm text-[#192448]">
              <Info className="w-4.5 h-4.5 text-[#7143EC] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Zero Browser Storage for Identity Documents</p>
                <p className="text-xs text-[#4C5570] leading-relaxed">
                  Government ID photographs and biometrics are never uploaded to or stored in browser storage (`localStorage` / `sessionStorage`). Production verification launches an external compliance partner session (such as Persona, Onfido, Stripe Identity, or Veriff) over an authorized backend token.
                </p>
              </div>
            </div>

            {record?.reviewerMessage && (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570]">
                {record.reviewerMessage}
              </div>
            )}
          </div>

          <form
            onSubmit={handleInitiate}
            className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5"
          >
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Prepare Verification Parameters
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">
                  Issuing Country / Region
                </span>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                >
                  {INTERNATIONAL_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">
                  Accepted Document Type
                </span>
                <select
                  value={docType}
                  onChange={(e) =>
                    setDocType(
                      e.target.value as 'passport' | 'national_id' | 'drivers_license',
                    )
                  }
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                >
                  <option value="passport">Passport</option>
                  <option value="national_id">National Identity Card</option>
                  <option value="drivers_license">Driver&apos;s License</option>
                </select>
              </label>
            </div>

            {error && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/20 p-3.5 text-xs text-[#192448]">
                {notice}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting
                  ? 'Checking Provider...'
                  : 'Request Identity Verification Session'}
              </Button>
              <Link
                to="/contributor/verification"
                className="text-sm font-medium text-[#737B91] hover:text-[#192448]"
              >
                Back to Verification Overview
              </Link>
            </div>
          </form>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Privacy Controls
            </h3>
            <p className="text-xs text-[#737B91] leading-relaxed">
              Identity evidence is temporary and encrypted where configured. You can delete your identity data now. Minimal verification status and audit records may remain where lawful.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="secondary" disabled={deleting} onClick={handleDelete}>
                {deleting ? 'Deleting...' : 'DELETE MY ID DATA NOW'}
              </Button>
              {deleteReceipt && (
                <span className="text-xs text-[#4C5570]">Receipt: {deleteReceipt}</span>
              )}
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Verification Lifecycle States
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {IDENTITY_LIFECYCLE.map((item) => {
                const isCurrent = (record?.status || 'not_started') === item.state;
                return (
                  <div
                    key={item.state}
                    className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                      isCurrent
                        ? 'bg-[#F0EBFF]/50 border-[#7143EC]/30'
                        : 'bg-[#F8F8FF] border-[#ECECF5]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#192448]">
                        {item.label}
                      </div>
                      <div className="text-xs text-[#737B91] mt-0.5">
                        {item.description}
                      </div>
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
