import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Button, LinkButton } from '../../components/buttons/Button';
import { AdminShell } from '../../components/admin/AdminShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import { formatInternationalDate } from '../../utils/formatters';

interface AdminIdentityCase {
  id: string;
  userId: string;
  accountType: string;
  countryCode: string;
  documentType: string;
  documentProfileId: string | null;
  status: string;
  assuranceLevel: string;
  riskOutcome: string | null;
  extractedFields: Record<string, unknown>;
  correctedFields: Record<string, unknown>;
  consentReference: string | null;
  decisionDueAt?: string | null;
  decisionOutcome?: string | null;
  createdAt: string;
  updatedAt: string;
}

function statusTone(status: string): StatusTone {
  if (status === 'verified') return 'success';
  if (status === 'failed' || status === 'technical_failure') return 'danger';
  if (status === 'manual_review_required') return 'warning';
  return 'lavender';
}

function formatCaseStatus(status: string): string {
  return status.replace(/_/g, ' ');
}

export function AdminIdentityVerificationPage() {
  const { caseId } = useParams();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cases, setCases] = useState<AdminIdentityCase[]>([]);
  const [selected, setSelected] = useState<AdminIdentityCase | null>(null);
  const [signals, setSignals] = useState<Array<Record<string, any>>>([]);
  const [evidence, setEvidence] = useState<Array<Record<string, any>>>([]);
  const [decisions, setDecisions] = useState<Array<Record<string, any>>>([]);
  const [receipts, setReceipts] = useState<Array<Record<string, any>>>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [decision, setDecision] = useState<'approve' | 'reject' | 'request_info' | 'escalate'>('approve');
  const [reasonCode, setReasonCode] = useState('details_mismatch');
  const [notes, setNotes] = useState('');
  const [notesError, setNotesError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const [res, rec] = await Promise.all([
      platformApiFetch<{ cases: AdminIdentityCase[] }>('/api/v1/admin/identity/cases', { token: sessionToken }),
      platformApiFetch<{ receipts: Array<Record<string, any>> }>('/api/v1/admin/identity/deletions', {
        token: sessionToken,
      }),
    ]);
    if (!res.ok) {
      setLoadError(res.error?.message || 'Could not load identity cases.');
    } else {
      setCases(res.data?.cases || []);
    }
    if (rec.ok && rec.data) setReceipts(rec.data.receipts || []);
    setLoading(false);
  }, [sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = useCallback(
    async (id: string) => {
      const res = await platformApiFetch<{
        case: AdminIdentityCase;
        signals: Array<Record<string, any>>;
        evidence: Array<Record<string, any>>;
        decisions: Array<Record<string, any>>;
      }>(`/api/v1/admin/identity/cases/${id}`, { token: sessionToken });
      if (res.ok && res.data) {
        setSelected(res.data.case);
        setSignals(res.data.signals || []);
        setEvidence(res.data.evidence || []);
        setDecisions(res.data.decisions || []);
      } else {
        pushToast({
          tone: 'error',
          title: 'Unable to load case detail',
          description: res.error?.message,
        });
      }
    },
    [sessionToken, pushToast],
  );

  useEffect(() => {
    if (!caseId) {
      setSelected(null);
      setSignals([]);
      setEvidence([]);
      setDecisions([]);
      return;
    }
    void loadDetail(caseId);
  }, [caseId, loadDetail]);

  async function submitDecision() {
    if (!selected) return;
    const trimmed = notes.trim();
    if (trimmed.length < 3) {
      setNotesError('Enter reviewer notes (at least 3 characters).');
      return;
    }
    setNotesError(null);
    setSubmitting(true);
    const res = await platformApiFetch<{ case: AdminIdentityCase }>(
      `/api/v1/admin/identity/cases/${selected.id}/decision`,
      {
        method: 'POST',
        token: sessionToken,
        body: { decision, reasonCode, notes: trimmed },
      },
    );
    setSubmitting(false);
    if (res.ok) {
      pushToast({ tone: 'success', title: `Case marked ${decision.replace(/_/g, ' ')}` });
      setNotes('');
      await load();
      await loadDetail(selected.id);
    } else {
      pushToast({
        tone: 'error',
        title: 'Decision failed',
        description: res.error?.message || 'The server rejected this decision.',
      });
    }
  }

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.userId.toLowerCase().includes(q) ||
        c.countryCode.toLowerCase().includes(q) ||
        c.documentType.toLowerCase().includes(q)
      );
    });
  }, [cases, statusFilter, searchQuery]);

  if (loading) {
    return (
      <AdminShell title="Identity Verification Review">
        <LoadingState label="Loading identity cases..." />
      </AdminShell>
    );
  }

  if (selected) {
    const extractedEntries = Object.entries(selected.extractedFields || {});
    return (
      <AdminShell
        title={`Case ${selected.id.slice(0, 8).toUpperCase()}`}
        subtitle="Secure reviewer view. Evidence metadata and validation signals are shown; raw identity images are not exposed in the browser."
      >
        <div className="space-y-4 max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <LinkButton to="/admin/identity" variant="secondary" size="sm">
              Back to queue
            </LinkButton>
            <StatusTag label={formatCaseStatus(selected.status)} tone={statusTone(selected.status)} />
          </div>

          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#4C5570]">
            <p>
              <span className="font-semibold text-[#192448]">Contributor:</span> {selected.userId}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Account type:</span> {selected.accountType}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Country:</span> {selected.countryCode}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Document:</span> {selected.documentType.replace(/_/g, ' ')}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Assurance:</span> {selected.assuranceLevel}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Risk outcome:</span>{' '}
              {selected.riskOutcome || 'not assessed'}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Decision due:</span>{' '}
              {selected.decisionDueAt ? formatInternationalDate(selected.decisionDueAt) : 'not set'}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Decision outcome:</span>{' '}
              {selected.decisionOutcome || 'pending'}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Consent reference:</span>{' '}
              {selected.consentReference || 'not recorded'}
            </p>
            <p>
              <span className="font-semibold text-[#192448]">Updated:</span>{' '}
              {formatInternationalDate(selected.updatedAt)}
            </p>
            <div className="sm:col-span-2">
              <span className="font-semibold text-[#192448]">Extracted fields:</span>{' '}
              {extractedEntries.length === 0
                ? 'none recorded'
                : extractedEntries
                    .map(([key, value]) => `${key}: ${String(value ?? '')}`)
                    .join(' · ')}
            </div>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#192448]">Evidence Metadata</h3>
            {evidence.length === 0 ? (
              <p className="text-xs text-[#737B91]">No active evidence records for this case.</p>
            ) : (
              <div className="space-y-2">
                {evidence.map((rec) => (
                  <div
                    key={String(rec.id)}
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs text-[#4C5570] flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      <span className="font-semibold text-[#192448]">{String(rec.side)}</span> · {String(rec.content_type)} ·{' '}
                      {Math.max(1, Math.round(Number(rec.size_bytes || 0) / 1024))} KB
                    </span>
                    <span>
                      {rec.encryption_status === 'aes256gcm' ? 'Encrypted' : String(rec.encryption_status)} · expires{' '}
                      {formatInternationalDate(rec.expires_at)} · deletion {String(rec.deletion_status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-[#737B91]">
              Evidence stays in private server-side storage. This console lists metadata only and does not display or
              return raw identity images.
            </p>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#192448]">Validation and Risk Signals</h3>
            {signals.length === 0 ? (
              <p className="text-xs text-[#737B91]">No signals recorded.</p>
            ) : (
              signals.map((s) => (
                <div
                  key={String(s.id || s.signal_code)}
                  className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs text-[#4C5570]"
                >
                  <p className="font-semibold text-[#192448]">
                    {String(s.check_category || s.signal_code)} — {String(s.result)}
                    {s.confidence !== null && s.confidence !== undefined ? ` (confidence ${s.confidence})` : ''}
                  </p>
                  <p>{s.limitations || 'No limitations recorded.'}</p>
                </div>
              ))
            )}
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#192448]">Audit History</h3>
            {decisions.length === 0 ? (
              <p className="text-xs text-[#737B91]">No reviewer decisions recorded for this case yet.</p>
            ) : (
              decisions.map((d) => (
                <div key={String(d.id)} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs text-[#4C5570]">
                  <p className="font-semibold text-[#192448]">
                    {String(d.decision).replace(/_/g, ' ')} · {formatInternationalDate(d.created_at || d.decided_at)}
                  </p>
                  <p>
                    Reason: {d.reason_code || 'not specified'}
                    {d.notes ? ` · Notes: ${d.notes}` : ''}
                  </p>
                </div>
              ))
            )}
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">Reviewer Decision</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Decision</span>
                <select
                  value={decision}
                  onChange={(e) => setDecision(e.target.value as typeof decision)}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448]"
                >
                  <option value="approve">Approve (verified)</option>
                  <option value="request_info">Request additional information</option>
                  <option value="reject">Decline</option>
                  <option value="escalate">Escalate</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#192448]">Reason code</span>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448]"
                >
                  <option value="details_mismatch">Details mismatch</option>
                  <option value="document_unreadable">Document unreadable</option>
                  <option value="expired_document">Expired document</option>
                  <option value="quality_issue">Image quality issue</option>
                  <option value="other">Other</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#192448]">Reviewer notes</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Explain the reason for this decision (minimum 3 characters)."
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448]"
              />
              {notesError && <span className="text-xs text-rose-600">{notesError}</span>}
            </label>
            <Button variant="primary" size="sm" loading={submitting} onClick={() => void submitDecision()}>
              Record Decision
            </Button>
          </section>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      title="Identity Verification Review"
      subtitle="First-party OppSift identity cases, evidence metadata, risk signals, reviewer decisions, and deletion receipts."
    >
      <div className="space-y-4 max-w-5xl">
        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search case ID, contributor, country, or document..."
            aria-label="Search identity cases"
            className="flex-1 min-w-0 rounded-xl border border-[#ECECF5] bg-white px-3.5 py-2 text-sm text-[#192448]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by case status"
            className="rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-sm text-[#192448]"
          >
            <option value="">All statuses</option>
            <option value="not_started">Not started</option>
            <option value="data_extracted">Data extracted</option>
            <option value="structural_validated">Structural validated</option>
            <option value="manual_review_required">Manual review</option>
            <option value="verified">Verified</option>
            <option value="failed">Failed</option>
          </select>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            Refresh
          </Button>
        </div>

        {loadError && (
          <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">
            {loadError}
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="w-6 h-6" />}
            title="No identity cases"
            description="Submitted first-party identity verification cases appear here. Only real backend records are shown."
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((c) => (
              <Link
                key={c.id}
                to={`/admin/identity/${c.id}`}
                className="block rounded-2xl bg-white border border-[#ECECF5] hover:border-[#3B63F5]/40 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[#192448] font-mono-data">
                      {c.id.slice(0, 8).toUpperCase()}
                    </div>
                    <div className="text-xs text-[#737B91]">
                      {c.countryCode} · {c.documentType.replace(/_/g, ' ')} · {c.userId}
                    </div>
                    {c.decisionDueAt && (
                      <div className="text-[11px] text-[#737B91] mt-0.5">
                        Decision due: {formatInternationalDate(c.decisionDueAt)}
                      </div>
                    )}
                  </div>
                  <StatusTag label={formatCaseStatus(c.status)} tone={statusTone(c.status)} />
                </div>
              </Link>
            ))}
          </div>
        )}

        <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2">
          <h3 className="font-display text-lg font-bold text-[#192448]">Deletion Operations</h3>
          {receipts.length === 0 ? (
            <p className="text-xs text-[#737B91]">No identity deletion receipts recorded yet.</p>
          ) : (
            receipts.map((r) => (
              <p key={String(r.id || r.receipt_reference)} className="text-xs text-[#4C5570]">
                <span className="font-mono-data">{String(r.receipt_reference || '')}</span> — {String(r.status)} —{' '}
                {formatInternationalDate(r.completed_at || r.requested_at)}
              </p>
            ))
          )}
        </section>
      </div>
    </AdminShell>
  );
}
