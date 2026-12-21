import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Button, LinkButton } from '../../components/buttons/Button';
import { AdminShell } from '../../components/admin/AdminShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';

export function AdminIdentityVerificationPage() {
  const { caseId } = useParams();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [cases, setCases] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [signals, setSignals] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');

  async function load() {
    setLoading(true);
    const res = await platformApiFetch<{ cases: any[] }>('/api/v1/admin/identity/cases', { token: sessionToken });
    const rec = await platformApiFetch<{ receipts: any[] }>('/api/v1/admin/identity/deletions', { token: sessionToken });
    setCases(res.data?.cases || []);
    setReceipts(rec.data?.receipts || []);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [sessionToken]);

  useEffect(() => {
    if (!caseId) {
      setSelected(null);
      setSignals([]);
      return;
    }
    const c = cases.find((x) => x.id === caseId);
    if (c) setSelected(c);
    platformApiFetch<{ case: any; signals: any[] }>(`/api/v1/admin/identity/cases/${caseId}`, { token: sessionToken }).then((r) => {
      if (r.data?.case) setSelected(r.data.case);
      if (r.data?.signals) setSignals(r.data.signals);
    });
  }, [caseId, cases, sessionToken]);

  async function decide(id: string, decision: 'approve' | 'reject' | 'request_info' | 'escalate') {
    const res = await platformApiFetch(`/api/v1/admin/identity/cases/${id}/decision`, {
      method: 'POST',
      token: sessionToken,
      body: { decision, reasonCode: decision, notes: `Reviewed via admin console (${decision})` },
    });
    if (res.ok) {
      pushToast({ tone: 'success', title: `Case ${decision}` });
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Decision failed', description: res.error?.message });
    }
  }

  const filtered = statusFilter ? cases.filter((c) => c.status === statusFilter) : cases;

  if (loading) return <AdminShell title="Identity Verification Review"><LoadingState label="Loading identity cases..." /></AdminShell>;

  if (selected) {
    return (
      <AdminShell title={`Case ${selected.id}`} subtitle="Secure reviewer view. Sensitive evidence is not displayed in the browser.">
        <div className="space-y-4">
          <LinkButton to="/admin/identity" variant="secondary" size="sm">Back to queue</LinkButton>
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2 text-sm text-[#4C5570]">
            <p><span className="font-semibold text-[#192448]">Contributor:</span> {selected.userId}</p>
            <p><span className="font-semibold text-[#192448]">Country:</span> {selected.countryCode}</p>
            <p><span className="font-semibold text-[#192448]">Document:</span> {selected.documentType}</p>
            <p><span className="font-semibold text-[#192448]">Status:</span> {selected.status}</p>
            <p><span className="font-semibold text-[#192448]">Assurance:</span> {selected.assuranceLevel}</p>
            <p><span className="font-semibold text-[#192448]">Risk outcome:</span> {selected.riskOutcome || 'not assessed'}</p>
            <p><span className="font-semibold text-[#192448]">Extracted fields:</span> {Object.keys(selected.extractedFields || {}).length}</p>
          </div>
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2">
            <h3 className="font-display text-lg font-bold text-[#192448]">Validation and Risk Signals</h3>
            {signals.length === 0 ? <p className="text-xs text-[#737B91]">No signals recorded.</p> : signals.map((s: any) => (
              <div key={s.id || s.signal_code} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs text-[#4C5570]">
                <p className="font-semibold text-[#192448]">{s.check_category} — {s.result}</p>
                <p>{s.limitations || 'No limitations recorded.'}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#192448]">Reviewer Decision</h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={() => decide(selected.id, 'approve')}>Approve</Button>
              <Button variant="secondary" size="sm" onClick={() => decide(selected.id, 'reject')}>Decline</Button>
              <Button variant="secondary" size="sm" onClick={() => decide(selected.id, 'request_info')}>Request Info</Button>
              <Button variant="secondary" size="sm" onClick={() => decide(selected.id, 'escalate')}>Escalate</Button>
            </div>
          </div>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell title="Identity Verification Review" subtitle="Global identity verification cases, risk signals, and reviewer decisions.">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-sm text-[#192448]">
            <option value="">All statuses</option>
            <option value="not_started">Not started</option>
            <option value="data_extracted">Data extracted</option>
            <option value="structural_validated">Structural validated</option>
            <option value="manual_review_required">Manual review</option>
            <option value="verified">Verified</option>
            <option value="failed">Failed</option>
          </select>
          <LinkButton to="/admin/identity" variant="secondary" size="sm">Refresh</LinkButton>
        </div>
        {filtered.length === 0 ? (
          <EmptyState icon={<ShieldCheck className="w-6 h-6" />} title="No identity cases" description="Submitted identity verification cases appear here." />
        ) : (
          <div className="space-y-3">
            {filtered.map((c: any) => (
              <Link
                key={c.id}
                to={`/admin/identity/${c.id}`}
                className="block rounded-2xl bg-white border border-[#ECECF5] hover:border-[#3B63F5]/40 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[#192448]">{c.id}</div>
                    <div className="text-xs text-[#737B91]">{c.countryCode} · {c.documentType} · {c.userId}</div>
                  </div>
                  <StatusTag label={c.status.replace(/_/g, ' ')} tone="lavender" />
                </div>
              </Link>
            ))}
          </div>
        )}
        {receipts.length > 0 && (
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2">
            <h3 className="font-display text-lg font-bold text-[#192448]">Deletion Operations</h3>
            {receipts.map((r: any) => (
              <p key={r.id || r.receipt_reference} className="text-xs text-[#4C5570]">{r.receipt_reference} — {r.status} — {r.completed_at || r.requested_at}</p>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
