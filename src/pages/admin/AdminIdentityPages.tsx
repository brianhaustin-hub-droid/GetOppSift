import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { AdminShell } from '../../components/admin/AdminShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import { formatInternationalDate } from '../../utils/formatters';
import { countryFilterLabel } from '../../data/contributorConstants';

interface AdminIdentityCase {
  id: string;
  userId: string;
  countryCode: string;
  documentType: string;
  status: string;
  assuranceLevel?: string;
  riskOutcome?: string | null;
  extractedFields?: Record<string, unknown>;
  assignedReviewer?: string | null;
  createdAt?: string;
  updatedAt?: string;
  submittedAt?: string | null;
  decisionDueAt?: string | null;
  decisionOutcome?: string | null;
  finalDecisionAt?: string | null;
  slaWarnedAt?: string | null;
  submissionCount?: number;
}

interface AdminIdentityDecision {
  id?: string;
  decision?: string;
  reason_code?: string | null;
  notes?: string | null;
  created_at?: string;
}

interface AdminIdentitySubmissionEvent {
  id?: string;
  event_type?: string;
  submitted_at?: string;
  submission_count?: number | null;
}

interface AdminIdentitySla {
  approachingEligible: boolean;
  overdueEligible: boolean;
  approachingReasons: string[];
  overdueReasons: string[];
  reasons: string[];
}

function slaReasonLabel(reason: string): string {
  switch (reason) {
    case 'account_not_active':
      return 'Account is not active.';
    case 'account_synthetic':
      return 'Account is marked synthetic.';
    case 'final_status_reached':
    case 'final_decision_recorded':
      return 'Case already has a final decision.';
    case 'status_not_eligible':
      return 'Case status is outside the eligible review states.';
    case 'correction_required':
      return 'Awaiting contributor resubmission after a correction request.';
    case 'already_overdue':
      return 'Already escalated as overdue for this submission cycle.';
    case 'missing_submitted_at':
      return 'No trustworthy submission timestamp on record.';
    case 'missing_decision_due_at':
      return 'No decision due date on record.';
    case 'deadline_not_submission_based':
      return 'Deadline is not 24 hours after the recorded submission.';
    case 'approaching_warning_already_sent':
      return 'Approaching-deadline warning already sent for this cycle.';
    default:
      return reason.replace(/_/g, ' ');
  }
}

interface AdminIdentitySignal {
  id?: string;
  signal_code?: string;
  check_category?: string;
  result?: string;
  limitations?: string;
}

type OutcomeChoice = 'request_info' | 'approve' | 'reject';

const SLA_HOURS = 24;

function maskCaseId(id: string): string {
  if (id.length <= 8) return id;
  return `${id.slice(0, 4)}••••${id.slice(-4)}`;
}

function getStatusTone(status: string): StatusTone {
  switch (status) {
    case 'verified':
    case 'approved':
      return 'success';
    case 'manual_review_required':
    case 'action_required':
    case 'needs_info':
      return 'warning';
    case 'failed':
    case 'rejected':
      return 'danger';
    case 'data_extracted':
    case 'structural_validated':
    case 'pending':
    case 'under_review':
      return 'lavender';
    default:
      return 'neutral';
  }
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'manual_review_required':
      return 'Manual review';
    case 'action_required':
      return 'Needs info';
    case 'data_extracted':
      return 'In review';
    case 'structural_validated':
      return 'In review';
    case 'under_review':
      return 'In review';
    case 'verified':
      return 'Verified';
    case 'failed':
      return 'Declined';
    case 'rejected':
      return 'Rejected';
    default:
      return status.replace(/_/g, ' ');
  }
}

function computeSla(submittedAt?: string | null, decisionDueAt?: string | null, status?: string): {
  label: string;
  dueLabel: string;
  state: 'closed' | 'ok' | 'due_soon' | 'overdue' | 'unknown';
} {
  if (status === 'verified' || status === 'approved' || status === 'rejected' || status === 'failed') {
    return { label: 'Closed', dueLabel: '—', state: 'closed' };
  }
  if (!submittedAt) {
    return { label: 'Excluded', dueLabel: 'No trustworthy submission timestamp', state: 'unknown' };
  }
  const submittedMs = Date.parse(submittedAt);
  if (Number.isNaN(submittedMs)) {
    return { label: 'Excluded', dueLabel: 'Invalid submission timestamp', state: 'unknown' };
  }
  const recordedDueMs = decisionDueAt ? Date.parse(decisionDueAt) : Number.NaN;
  const dueMs = Number.isNaN(recordedDueMs) ? submittedMs + SLA_HOURS * 60 * 60 * 1000 : recordedDueMs;
  const remainingMs = dueMs - Date.now();
  const dueLabel = `Due ${formatInternationalDate(new Date(dueMs).toISOString())}`;

  if (remainingMs <= 0) {
    return { label: 'Overdue', dueLabel, state: 'overdue' };
  }
  const hours = Math.floor(remainingMs / (60 * 60 * 1000));
  const mins = Math.floor((remainingMs % (60 * 60 * 1000)) / (60 * 1000));
  return {
    label: `${hours}h ${mins}m left`,
    dueLabel,
    state: hours < 4 ? 'due_soon' : 'ok',
  };
}

function formatSignalTone(result?: string): StatusTone {
  const val = (result || '').toLowerCase();
  if (val.includes('pass') || val.includes('ok') || val.includes('clear')) return 'success';
  if (val.includes('review') || val.includes('warn') || val.includes('match') || val.includes('dup')) return 'warning';
  if (val.includes('fail') || val.includes('reject')) return 'danger';
  return 'neutral';
}

export function AdminIdentityVerificationPage() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cases, setCases] = useState<AdminIdentityCase[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [selected, setSelected] = useState<AdminIdentityCase | null>(null);
  const [signals, setSignals] = useState<AdminIdentitySignal[]>([]);
  const [decisions, setDecisions] = useState<AdminIdentityDecision[]>([]);
  const [submissionEvents, setSubmissionEvents] = useState<AdminIdentitySubmissionEvent[]>([]);
  const [slaDetail, setSlaDetail] = useState<AdminIdentitySla | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Queue filters (Screen 17)
  const [statusFilter, setStatusFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Decision state (Screen 18)
  const [decisionChoice, setDecisionChoice] = useState<OutcomeChoice>('request_info');
  const [reasonNotes, setReasonNotes] = useState('');
  const [notesError, setNotesError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const [res, rec] = await Promise.all([
      platformApiFetch<{ cases: AdminIdentityCase[] }>('/api/v1/admin/identity/cases', {
        token: sessionToken,
      }),
      platformApiFetch<{ receipts: any[] }>('/api/v1/admin/identity/deletions', {
        token: sessionToken,
      }),
    ]);
    if (!res.ok) {
      setLoadError(res.error?.message || 'Unable to load identity review queue.');
      setCases([]);
    } else {
      setCases(res.data?.cases || []);
    }
    setReceipts(rec.data?.receipts || []);
    setLoading(false);
  }, [sessionToken]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!caseId) {
      setSelected(null);
      setSignals([]);
      setDecisions([]);
      setSubmissionEvents([]);
      setSlaDetail(null);
      return;
    }
    const existing = cases.find((x) => x.id === caseId) || null;
    if (existing) setSelected(existing);
    setDetailLoading(true);
    setReasonNotes('');
    setNotesError(null);
    platformApiFetch<{
      case: AdminIdentityCase;
      signals: AdminIdentitySignal[];
      decisions?: AdminIdentityDecision[];
      submissionEvents?: AdminIdentitySubmissionEvent[];
      sla?: AdminIdentitySla | null;
    }>(
      `/api/v1/admin/identity/cases/${caseId}`,
      { token: sessionToken },
    ).then((r) => {
      if (r.data?.case) setSelected(r.data.case);
      setSignals(r.data?.signals || []);
      setDecisions(r.data?.decisions || []);
      setSubmissionEvents(r.data?.submissionEvents || []);
      setSlaDetail(r.data?.sla || null);
      setDetailLoading(false);
    });
  }, [caseId, cases, sessionToken]);

  const countries = useMemo(() => {
    const set = new Set<string>();
    cases.forEach((c) => {
      if (c.countryCode) set.add(c.countryCode);
    });
    return Array.from(set).sort();
  }, [cases]);

  const kpis = useMemo(() => {
    let open = 0;
    let dueSoon = 0;
    let overdue = 0;
    let manual = 0;
    for (const c of cases) {
      const sla = computeSla(c.submittedAt, c.decisionDueAt, c.status);
      if (sla.state !== 'closed') open += 1;
      if (sla.state === 'due_soon') dueSoon += 1;
      if (sla.state === 'overdue') overdue += 1;
      if (c.status === 'manual_review_required') manual += 1;
    }
    return { open, dueSoon, overdue, manual };
  }, [cases]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (countryFilter && c.countryCode !== countryFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.userId.toLowerCase().includes(q) ||
        c.countryCode.toLowerCase().includes(q) ||
        c.documentType.toLowerCase().includes(q)
      );
    });
  }, [cases, statusFilter, countryFilter, searchQuery]);

  async function submitDecision(action: 'approve' | 'reject' | 'request_info' | 'escalate') {
    if (!selected) return;
    const trimmed = reasonNotes.trim();
    if (trimmed.length < 3) {
      setNotesError('Enter a decision reason (at least 3 characters) before saving.');
      return;
    }
    setNotesError(null);
    setSubmitting(true);
    const res = await platformApiFetch(`/api/v1/admin/identity/cases/${selected.id}/decision`, {
      method: 'POST',
      token: sessionToken,
      body: {
        decision: action,
        reasonCode: action,
        notes: trimmed,
      },
    });
    setSubmitting(false);
    if (res.ok) {
      pushToast({ tone: 'success', title: `Decision saved: ${action.replace(/_/g, ' ')}` });
      await loadQueue();
      navigate('/admin/identity');
    } else {
      pushToast({
        tone: 'error',
        title: 'Decision failed',
        description: res.error?.message || 'Unable to save reviewer decision.',
      });
    }
  }

  /* ========================================================================
     SCREEN 18 — Review Identity Case (/admin/identity/:caseId)
     ======================================================================== */
  if (caseId) {
    if (detailLoading && !selected) {
      return (
        <AdminShell
          title="Review identity case"
          subtitle="A secure reviewer workspace for evidence, transparent checks, SLA and reasoned decisions."
        >
          <LoadingState label="Loading identity case..." />
        </AdminShell>
      );
    }

    if (!selected) {
      return (
        <AdminShell
          title="Review identity case"
          subtitle="A secure reviewer workspace for evidence, transparent checks, SLA and reasoned decisions."
        >
          <EmptyState
            icon={<ShieldCheck className="w-6 h-6" />}
            title="Case not found"
            description="Return to the identity review queue to select an active case."
            action={
              <LinkButton to="/admin/identity" variant="secondary" size="sm">
                Back to queue
              </LinkButton>
            }
          />
        </AdminShell>
      );
    }

    const sla = computeSla(selected.submittedAt, selected.decisionDueAt, selected.status);
    const displaySignals =
      signals.length > 0
        ? signals
        : [
            {
              signal_code: 'mrz_structure',
              check_category: 'MRZ / field structure',
              result: 'Unavailable',
              limitations: 'Format only; not authenticity proof',
            },
            {
              signal_code: 'issuer_validation',
              check_category: 'Issuer validation',
              result: 'Unavailable',
              limitations: 'Manual path required',
            },
            {
              signal_code: 'duplicate_signal',
              check_category: 'Duplicate signal',
              result: 'Not assessed',
              limitations: 'Investigate context; do not auto-reject',
            },
          ];

    return (
      <AdminShell
        title="Review identity case"
        subtitle="A secure reviewer workspace for evidence, transparent checks, SLA and reasoned decisions."
        actions={
          <LinkButton to="/admin/identity" variant="secondary" size="sm">
            <ArrowLeft className="w-4 h-4" />
            Back to queue
          </LinkButton>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Case Metadata, SLA, Evidence & Checks */}
          <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECECF5] pb-5">
              <div className="space-y-1 min-w-0">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#192448] break-words">
                  {selected.userId} · {selected.countryCode}{' '}
                  {selected.documentType.replace(/_/g, ' ')}
                </h2>
                <p className="text-xs text-[#737B91]">
                  Case <span className="font-mono-data">{maskCaseId(selected.id)}</span>
                  {selected.submittedAt
                    ? ` · Submitted ${formatInternationalDate(selected.submittedAt)}`
                    : ' · No submission timestamp'}
                </p>
              </div>
              <StatusTag
                label={formatStatusLabel(selected.status)}
                tone={getStatusTone(selected.status)}
              />
            </div>

            {/* Submission-based SLA */}
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                Submission-based SLA
              </div>
              <div className="flex flex-wrap items-baseline gap-4">
                <span
                  className={`font-display text-xl sm:text-2xl font-bold ${
                    sla.state === 'overdue'
                      ? 'text-rose-700'
                      : sla.state === 'due_soon'
                        ? 'text-amber-700'
                        : 'text-[#192448]'
                  }`}
                >
                  {sla.label}
                </span>
                <span className="text-xs text-[#737B91]">{sla.dueLabel}</span>
              </div>
            </div>

            {/* Automated SLA eligibility and reasons */}
            {slaDetail && (
              <div className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                    Automated SLA processing
                  </span>
                  <StatusTag
                    label={slaDetail.approachingEligible || slaDetail.overdueEligible ? 'Eligible' : 'Excluded'}
                    tone={slaDetail.approachingEligible || slaDetail.overdueEligible ? 'success' : 'warning'}
                  />
                </div>
                <div className="text-xs text-[#4C5570]">
                  Approaching-deadline warning: {slaDetail.approachingEligible ? 'eligible' : 'excluded'}.
                  {' '}Overdue escalation: {slaDetail.overdueEligible ? 'eligible' : 'excluded'}.
                </div>
                {slaDetail.reasons.length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-[#4C5570] space-y-1">
                    {slaDetail.reasons.map((reason) => (
                      <li key={reason}>{slaReasonLabel(reason)}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Case history: submissions and reviewer decisions */}
            <div className="space-y-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                Case history
              </h3>
              {submissionEvents.length === 0 && decisions.length === 0 ? (
                <p className="text-xs text-[#737B91]">No submission events or reviewer decisions recorded yet.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {submissionEvents.map((ev, idx) => (
                    <div key={ev.id || idx} className="rounded-lg border border-[#ECECF5] bg-white px-3 py-2 flex flex-wrap justify-between gap-2">
                      <span className="font-semibold text-[#192448]">
                        {ev.event_type === 'resubmitted' ? 'Resubmission' : 'Submission'}
                        {ev.submission_count ? ` · cycle ${ev.submission_count}` : ''}
                      </span>
                      <span className="text-[#737B91]">
                        {ev.submitted_at ? formatInternationalDate(ev.submitted_at) : '—'}
                      </span>
                    </div>
                  ))}
                  {decisions.map((d, idx) => (
                    <div key={d.id || idx} className="rounded-lg border border-[#ECECF5] bg-white px-3 py-2 space-y-1">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="font-semibold text-[#192448]">
                          Reviewer decision: {(d.decision || '').replace(/_/g, ' ')}
                        </span>
                        <span className="text-[#737B91]">
                          {d.created_at ? formatInternationalDate(d.created_at) : '—'}
                        </span>
                      </div>
                      {d.notes && <p className="text-[#4C5570]">{d.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Evidence & Checks */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                  Evidence and checks
                </h3>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                  <Lock className="w-3 h-3" />
                  Restricted access · audited
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {['Front image', 'Back image'].map((label) => (
                  <div
                    key={label}
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-5 text-center space-y-1"
                  >
                    <div className="text-xs font-semibold text-[#192448]">{label}</div>
                    <p className="text-[11px] text-[#737B91]">
                      Encrypted server-side evidence is not streamed directly into this browser view.
                    </p>
                  </div>
                ))}
              </div>

              <div className="divide-y divide-[#ECECF5] border-t border-[#ECECF5]">
                {displaySignals.map((sig, idx) => (
                  <div
                    key={sig.id || sig.signal_code || idx}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="font-semibold text-[#192448] min-w-[160px]">
                      {(sig.check_category || sig.signal_code || 'Check').replace(/_/g, ' ')}
                    </div>
                    <StatusTag
                      label={sig.result || 'Unavailable'}
                      tone={formatSignalTone(sig.result)}
                    />
                    <div className="text-[#737B91] flex-1 min-w-[180px] text-left sm:text-right">
                      {sig.limitations || 'No limitations recorded.'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Right: Reviewer Decision */}
          <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Reviewer decision
              </h3>
              <p className="text-xs text-[#737B91]">
                Select a reasoned outcome. Every decision is attributable and audited.
              </p>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  {
                    id: 'request_info',
                    title: 'Request fresh submission (correction required)',
                    note: 'Reopens the review period after the contributor resubmits.',
                  },
                  {
                    id: 'approve',
                    title: 'Approve',
                    note: 'Only when evidence supports policy.',
                  },
                  {
                    id: 'reject',
                    title: 'Reject with appeal path',
                    note: 'Specific reason and appeal route.',
                  },
                ] as const
              ).map((opt) => {
                const active = decisionChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDecisionChoice(opt.id)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#F8F8FF] border-[#7143EC] shadow-[0_0_0_1px_rgba(113,67,236,0.2)]'
                        : 'bg-white border-[#ECECF5] hover:border-[#3B63F5]/40'
                    }`}
                  >
                    <div className="text-sm font-bold text-[#192448]">{opt.title}</div>
                    <p className="text-xs text-[#737B91] mt-0.5">{opt.note}</p>
                  </button>
                );
              })}
            </div>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
                Decision reason (required)
              </span>
              <textarea
                rows={3}
                value={reasonNotes}
                onChange={(e) => {
                  setReasonNotes(e.target.value);
                  if (notesError) setNotesError(null);
                }}
                placeholder="Explain the exact issue and what the contributor can do..."
                className="w-full rounded-xl border border-[#ECECF5] bg-white px-3.5 py-2.5 text-sm text-[#192448] placeholder:text-[#737B91] focus:outline-2 focus:outline-[#3B63F5]"
              />
              {notesError && (
                <span className="text-xs text-rose-600 font-medium">{notesError}</span>
              )}
            </label>

            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
              Unavailable checks alone are not grounds for rejection.
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="primary"
                size="md"
                loading={submitting}
                disabled={submitting}
                className="justify-center"
                onClick={() => void submitDecision(decisionChoice)}
              >
                Save decision
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={submitting}
                className="justify-center"
                onClick={() => void submitDecision('escalate')}
              >
                Escalate
              </Button>
            </div>
          </aside>
        </div>
      </AdminShell>
    );
  }

  /* ========================================================================
     SCREEN 17 — Identity Review Queue (/admin/identity)
     ======================================================================== */
  return (
    <AdminShell
      title="Identity review queue"
      subtitle="Manage submitted cases, manual reviews, due dates and overdue escalation."
    >
      <div className="space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'OPEN CASES', value: kpis.open, note: 'Awaiting review' },
            { label: 'DUE SOON', value: kpis.dueSoon, note: 'Inside target window' },
            { label: 'OVERDUE', value: kpis.overdue, note: 'Require escalation' },
            { label: 'MANUAL REVIEW', value: kpis.manual, note: 'Automation unavailable / ambiguous' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl bg-white border border-[#ECECF5] p-5 min-w-0"
            >
              <div className="text-[11px] font-bold tracking-wider text-[#737B91]">
                {kpi.label}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#192448] mt-1">
                {loading ? '—' : kpi.value}
              </div>
              <div className="text-xs text-[#737B91] mt-1 truncate">{kpi.note}</div>
            </div>
          ))}
        </div>

        {/* Queue Table Card */}
        <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#192448]">
              Identity review queue
            </h2>
            <Button variant="secondary" size="sm" onClick={() => void loadQueue()}>
              Refresh
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="h-10 rounded-xl border border-[#ECECF5] bg-white px-3 text-xs font-medium text-[#192448]"
            >
              <option value="">All statuses</option>
              <option value="not_started">Not started</option>
              <option value="data_extracted">In review</option>
              <option value="structural_validated">Structural validated</option>
              <option value="manual_review_required">Manual review</option>
              <option value="action_required">Needs info</option>
              <option value="verified">Verified</option>
              <option value="failed">Declined</option>
            </select>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              aria-label="Filter by country"
              className="h-10 rounded-xl border border-[#ECECF5] bg-white px-3 text-xs font-medium text-[#192448]"
            >
              <option value="">All countries</option>
              {countries.map((code) => (
                <option key={code} value={code}>
                  {countryFilterLabel(code)}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#737B91] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search case / user"
                aria-label="Search identity review queue"
                className="w-full h-10 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] pl-8 pr-3 text-xs text-[#192448] placeholder:text-[#737B91] focus:outline-2 focus:outline-[#3B63F5]"
              />
            </div>
          </div>

          {loading ? (
            <LoadingState label="Loading identity cases..." />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={() => void loadQueue()} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-6 h-6" />}
              title="No identity cases"
              description="Submitted identity verification cases appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[720px]">
                <thead>
                  <tr className="border-b border-[#ECECF5] text-[10px] font-bold uppercase tracking-wider text-[#737B91]">
                    <th className="py-2.5 pr-4">Contributor</th>
                    <th className="py-2.5 pr-4">Country / Document</th>
                    <th className="py-2.5 pr-4">Submitted</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">SLA</th>
                    <th className="py-2.5 pr-4">Assigned</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECF5] text-xs">
                  {filtered.map((c) => {
                    const sla = computeSla(c.submittedAt, c.decisionDueAt, c.status);
                    return (
                      <tr key={c.id} className="hover:bg-[#F8F8FF]/60 transition-colors">
                        <td className="py-3.5 pr-4 font-semibold text-[#192448] truncate max-w-[160px]">
                          {c.userId}
                        </td>
                        <td className="py-3.5 pr-4 text-[#4C5570]">
                          {c.countryCode} · {c.documentType.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3.5 pr-4 text-[#737B91]">
                          {c.submittedAt ? formatInternationalDate(c.submittedAt) : 'Not submitted'}
                        </td>
                        <td className="py-3.5 pr-4">
                          <StatusTag
                            label={formatStatusLabel(c.status)}
                            tone={getStatusTone(c.status)}
                          />
                        </td>
                        <td
                          className={`py-3.5 pr-4 font-medium ${
                            sla.state === 'overdue'
                              ? 'text-rose-700'
                              : sla.state === 'due_soon'
                                ? 'text-amber-700'
                                : 'text-[#4C5570]'
                          }`}
                        >
                          {sla.label}
                        </td>
                        <td className="py-3.5 pr-4 text-[#737B91]">
                          {c.assignedReviewer || 'Unassigned'}
                        </td>
                        <td className="py-3.5 text-right">
                          <Link
                            to={`/admin/identity/${c.id}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#7143EC] hover:text-[#3B63F5]"
                          >
                            Open
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-[11px] text-[#737B91] pt-1">
            Live queue sourced strictly from persisted cases. SLA derives from submission timestamp.
          </p>
        </section>

        {/* Deletion Operations */}
        {receipts.length > 0 && (
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#192448]">
              Deletion Operations
            </h3>
            <div className="divide-y divide-[#ECECF5]">
              {receipts.map((r: any) => (
                <div
                  key={r.id || r.receipt_reference}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4C5570]"
                >
                  <span className="font-mono-data font-semibold text-[#192448]">
                    {r.receipt_reference || r.receiptReference}
                  </span>
                  <StatusTag label={r.status || 'completed'} tone="success" />
                  <span className="text-[#737B91]">
                    {r.completed_at || r.requested_at || '—'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </AdminShell>
  );
}
