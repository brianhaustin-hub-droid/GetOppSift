import React, { useEffect, useState } from 'react';
import {
  Activity,
  CreditCard,
  HelpCircle,
  KeyRound,
  Users,
  Scale,
  ScrollText,
  Settings,
} from 'lucide-react';
import { Button } from '../../components/buttons/Button';
import { AdminShell } from '../../components/admin/AdminShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  AdminAuditEvent,
  AdminDisputeRecord,
  AdminPlatformSettings,
} from '../../types/platformExtended';
import type { SupportTicket } from '../../types/contributorPlatform';

interface AdminFinanceData {
  earnings: Array<{
    id: string;
    contributorName: string;
    projectTitle: string;
    sourceType: string;
    amount: number;
    currency: string;
    status: string;
    recordedAt: string;
  }>;
  payouts: Array<{
    id: string;
    contributorName: string;
    reference: string;
    amount: number;
    currency: string;
    status: string;
    methodSummary: string;
  }>;
  invoices: Array<{
    id: string;
    organizationName: string;
    invoiceNumber: string;
    amount: number;
    currency: string;
    status: string;
  }>;
  summary: {
    currency: string;
    pendingReview: number;
    approved: number;
    payable: number;
    paid: number;
    paidOut: number;
    invoiceTotal: number;
    paymentProviderConfigured: boolean;
  };
}

export function AdminFinancePages({
  tab = 'finance',
}: {
  tab?: 'finance' | 'payouts' | 'earnings';
}) {
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [finance, setFinance] = useState<AdminFinanceData | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ finance: AdminFinanceData }>('/api/v1/admin/finance', {
        token: sessionToken,
      });
      if (!cancelled) {
        setFinance(res.data?.finance || null);
        setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const money = (value: number, currency: string) =>
    `${currency} ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <AdminShell
      title={
        tab === 'payouts'
          ? 'Global Payout Operations'
          : tab === 'earnings'
            ? 'Platform Earnings Ledger'
            : 'Finance & Reconciliation'
      }
      subtitle="Audit hourly vs. deliverable ledger state transitions. No live payout credentials or external payment processors are activated in this phase."
    >
      {loading || !finance ? (
        <LoadingState label="Loading financial records..." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Pending Disbursements</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                {money(finance.summary.pendingReview, finance.summary.currency)}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Ledger Integrity Mode</div>
              <div className="pt-2">
                <StatusTag label="Server-Verified Only" tone="success" />
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">External Payout Rails</div>
              <div className="pt-2">
                <StatusTag
                  label={finance.summary.paymentProviderConfigured ? 'Configured' : 'Standby (Unactivated)'}
                  tone="neutral"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Approved / Payable</div>
              <div className="font-mono-data text-lg font-bold text-[#192448] mt-1">
                {money(finance.summary.approved, finance.summary.currency)} / {money(finance.summary.payable, finance.summary.currency)}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Paid Earnings</div>
              <div className="font-mono-data text-lg font-bold text-[#192448] mt-1">
                {money(finance.summary.paid, finance.summary.currency)}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Invoiced Total</div>
              <div className="font-mono-data text-lg font-bold text-[#192448] mt-1">
                {money(finance.summary.invoiceTotal, finance.summary.currency)}
              </div>
            </div>
          </div>

          {tab === 'payouts' ? (
            finance.payouts.length === 0 ? (
              <EmptyState
                icon={<CreditCard className="w-6 h-6" />}
                title="No payout records"
                description="Payout records appear here only when a verified payout record exists. No payout provider is active."
              />
            ) : (
              <div className="space-y-3">
                {finance.payouts.map((p) => (
                  <div key={p.id} className="rounded-2xl bg-white border border-[#ECECF5] p-5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#192448]">{p.reference} · {p.contributorName}</div>
                      <div className="text-xs text-[#737B91]">{p.methodSummary || 'No payment method on record'}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-data text-sm font-bold text-[#192448]">
                        {money(p.amount, p.currency)}
                      </div>
                      <StatusTag label={p.status.replace(/_/g, ' ')} tone={p.status === 'paid' ? 'success' : 'lavender'} />
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : finance.earnings.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="w-6 h-6" />}
              title="No live financial transactions"
              description="Approved contributor ledger entries and organization settlement batches populate here once live project billing is enabled."
            />
          ) : (
            <div className="space-y-3">
              {finance.earnings.map((e) => (
                <div key={e.id} className="rounded-2xl bg-white border border-[#ECECF5] p-5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[#192448]">{e.contributorName} · {e.projectTitle}</div>
                    <div className="text-xs text-[#737B91]">{e.sourceType.replace(/_/g, ' ')} · {new Date(e.recordedAt).toLocaleDateString()}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-data text-sm font-bold text-[#192448]">{money(e.amount, e.currency)}</div>
                    <StatusTag label={e.status.replace(/_/g, ' ')} tone={e.status === 'paid' ? 'success' : 'lavender'} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}

export function AdminGovernancePages({
  view = 'disputes',
}: {
  view?: 'disputes' | 'support' | 'roles' | 'accounts' | 'audit_logs' | 'settings' | 'system_health';
}) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [disputes, setDisputes] = useState<AdminDisputeRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEvent[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditActor, setAuditActor] = useState('');
  const [auditTarget, setAuditTarget] = useState('');
  const [auditOrganization, setAuditOrganization] = useState('');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(25);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [selectedAudit, setSelectedAudit] = useState<AdminAuditEvent | null>(null);
  const [settings, setSettings] = useState<AdminPlatformSettings | null>(null);
  const [healthInfo, setHealthInfo] = useState<Record<string, unknown> | null>(null);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [supportReply, setSupportReply] = useState<Record<string, string>>({});
  const [roleUsers, setRoleUsers] = useState<Array<{ uid: string; email: string; displayName: string; accountType: string; isAdmin: boolean; adminGrantedBy?: string | null; adminGrantedAt?: string | null }>>([]);
  const [grantAuthorityAvailable, setGrantAuthorityAvailable] = useState(false);
  const [roleFilter, setRoleFilter] = useState('');
  const [accountUsers, setAccountUsers] = useState<Array<{ uid: string; email: string; displayName: string; accountType: string; accountStatus: string; role?: string; createdAt: string }>>([]);
  const [accountQuery, setAccountQuery] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState('');
  const [accountStatusFilter, setAccountStatusFilter] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [dispRes, setRes, hRes] = await Promise.all([
        platformApiFetch<{ disputes: AdminDisputeRecord[] }>('/api/v1/admin/disputes', {
          token: sessionToken,
        }),
        platformApiFetch<{ settings: AdminPlatformSettings }>('/api/v1/admin/settings', {
          token: sessionToken,
        }),
        platformApiFetch<Record<string, unknown>>('/api/health'),
      ]);
      if (!cancelled) {
        setDisputes(dispRes.data?.disputes || []);
        setSettings(setRes.data?.settings || null);
        setHealthInfo(hRes.data || null);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, view]);

  useEffect(() => {
    let cancelled = false;
    if (view !== 'audit_logs') return;
    async function loadAuditLogs() {
      setAuditLoading(true);
      const params = new URLSearchParams();
      if (auditQuery.trim()) params.set('q', auditQuery.trim());
      if (auditAction.trim()) params.set('action', auditAction.trim());
      if (auditActor.trim()) params.set('actor', auditActor.trim());
      if (auditTarget.trim()) params.set('target', auditTarget.trim());
      if (auditOrganization.trim()) params.set('organizationId', auditOrganization.trim());
      if (auditFrom) params.set('from', auditFrom);
      if (auditTo) params.set('to', new Date(`${auditTo}T23:59:59.999Z`).toISOString());
      params.set('page', String(auditPage));
      params.set('pageSize', String(auditPageSize));
      const res = await platformApiFetch<{ logs: AdminAuditEvent[]; total: number; page: number; pageSize: number; totalPages: number }>(
        '/api/v1/admin/audit-logs?' + params.toString(),
        { token: sessionToken },
      );
      if (!cancelled) {
        setAuditLogs(res.data?.logs || []);
        setAuditTotal(res.data?.total || 0);
        setAuditTotalPages(res.data?.totalPages || 1);
        if (res.data?.page && res.data.page !== auditPage) setAuditPage(res.data.page);
        setAuditLoading(false);
      }
    }
    void loadAuditLogs();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, view, auditQuery, auditAction, auditActor, auditTarget, auditOrganization, auditFrom, auditTo, auditPage, auditPageSize]);

  useEffect(() => {
    let cancelled = false;
    if (view !== 'roles') return;
    async function loadRoles() {
      const res = await platformApiFetch<{ users: Array<{ uid: string; email: string; displayName: string; accountType: string; isAdmin: boolean; adminGrantedBy?: string | null; adminGrantedAt?: string | null }>; grantAuthorityAvailable?: boolean }>('/api/v1/admin/roles', { token: sessionToken });
      if (!cancelled) {
        setRoleUsers(res.data?.users || []);
        setGrantAuthorityAvailable(Boolean(res.data?.grantAuthorityAvailable));
      }
    }
    void loadRoles();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, view]);

  useEffect(() => {
    let cancelled = false;
    if (view !== 'accounts') return;
    async function loadAccounts() {
      const params = new URLSearchParams();
      if (accountQuery) params.set('q', accountQuery);
      if (accountTypeFilter) params.set('accountType', accountTypeFilter);
      if (accountStatusFilter) params.set('status', accountStatusFilter);
      const res = await platformApiFetch<{ users: Array<{ uid: string; email: string; displayName: string; accountType: string; accountStatus: string; createdAt: string }> }>('/api/v1/admin/accounts?' + params.toString(), { token: sessionToken });
      if (!cancelled) setAccountUsers(res.data?.users || []);
    }
    void loadAccounts();
    return () => { cancelled = true; };
  }, [sessionToken, view, accountQuery, accountTypeFilter, accountStatusFilter]);

  async function handleRoleChange(uid: string, grant: boolean) {
    const user = roleUsers.find((u) => u.uid === uid);
    const confirmed = window.confirm(
      grant
        ? `Grant administrator access to ${user?.email || uid}?`
        : `Revoke administrator access from ${user?.email || uid}?`,
    );
    if (!confirmed) return;
    const res = await platformApiFetch('/api/v1/admin/roles/' + uid + (grant ? '/grant' : ''), {
      method: grant ? 'POST' : 'DELETE',
      token: sessionToken,
    });
    if (res.ok) {
      setRoleUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, isAdmin: grant } : u)));
      pushToast({ tone: 'success', title: grant ? 'Administrator role granted' : 'Administrator role revoked' });
    } else {
      pushToast({ tone: 'error', title: 'Role update refused', description: res.error?.message });
    }
  }

  async function handleSuspendAccount(uid: string) {
    const user = accountUsers.find((u) => u.uid === uid);
    const reason = window.prompt('Suspension reason (required):');
    if (!reason || reason.trim().length < 3) return;
    if (!window.confirm(`Suspend ${user?.email || uid}?`)) return;
    const res = await platformApiFetch('/api/v1/admin/accounts/' + uid + '/suspend', {
      method: 'POST',
      token: sessionToken,
      body: { reason: reason.trim() },
    });
    if (res.ok) {
      setAccountUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, accountStatus: 'suspended' } : u)));
      pushToast({ tone: 'success', title: 'Account suspended' });
    } else {
      pushToast({ tone: 'error', title: 'Suspension refused', description: res.error?.message });
    }
  }

  async function handleReactivateAccount(uid: string) {
    const user = accountUsers.find((u) => u.uid === uid);
    const reason = window.prompt('Reactivation reason (required):');
    if (!reason || reason.trim().length < 3) return;
    if (!window.confirm(`Reactivate ${user?.email || uid}?`)) return;
    const res = await platformApiFetch('/api/v1/admin/accounts/' + uid + '/reactivate', {
      method: 'POST',
      token: sessionToken,
      body: { reason: reason.trim() },
    });
    if (res.ok) {
      setAccountUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, accountStatus: 'active' } : u)));
      pushToast({ tone: 'success', title: 'Account reactivated' });
    } else {
      pushToast({ tone: 'error', title: 'Reactivation refused', description: res.error?.message });
    }
  }

  async function handleDisputeStatus(id: string, status: 'investigating' | 'resolved' | 'closed') {
    const res = await platformApiFetch<{ dispute: AdminDisputeRecord }>('/api/v1/admin/disputes/' + id, {
      method: 'PATCH',
      token: sessionToken,
      body: { status, resolutionNotes: status === 'investigating' ? '' : 'Reviewed and resolved by administrator.' },
    });
    if (res.ok && res.data?.dispute) {
      setDisputes((prev) => prev.map((d) => (d.id === id ? res.data!.dispute : d)));
      pushToast({ tone: 'success', title: 'Dispute status updated' });
    } else {
      pushToast({ tone: 'error', title: 'Dispute update failed', description: res.error?.message });
    }
  }

  async function handleSupportStatus(id: string, status: 'in_review' | 'resolved') {
    const res = await platformApiFetch<{ ticket: SupportTicket }>('/api/v1/admin/support-tickets/' + id + '/status', {
      method: 'PATCH',
      token: sessionToken,
      body: { status },
    });
    if (res.ok && res.data?.ticket) {
      setSupportTickets((prev) => prev.map((t) => (t.id === id ? res.data!.ticket : t)));
      pushToast({ tone: 'success', title: 'Support status updated' });
    } else {
      pushToast({ tone: 'error', title: 'Support status update failed', description: res.error?.message });
    }
  }

  async function handleAdminSupportReply(ticketId: string) {
    const body = (supportReply[ticketId] || '').trim();
    if (body.length < 1) return;
    const res = await platformApiFetch<{ ticket: SupportTicket }>('/api/v1/admin/support-tickets/' + ticketId + '/replies', {
      method: 'POST',
      token: sessionToken,
      body: { body },
    });
    if (res.ok && res.data?.ticket) {
      setSupportTickets((prev) => prev.map((t) => (t.id === ticketId ? res.data!.ticket : t)));
      setSupportReply((prev) => ({ ...prev, [ticketId]: '' }));
      pushToast({ tone: 'success', title: 'Support response sent' });
    } else {
      pushToast({ tone: 'error', title: 'Support response failed', description: res.error?.message });
    }
  }

  useEffect(() => {
    let cancelled = false;
    if (view !== 'support') return;
    async function loadSupport() {
      const res = await platformApiFetch<{ tickets: SupportTicket[] }>('/api/v1/admin/support-tickets', {
        token: sessionToken,
      });
      if (!cancelled) setSupportTickets(res.data?.tickets || []);
    }
    void loadSupport();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, view]);

  async function handleSaveSettings() {
    if (!settings) return;
    const res = await platformApiFetch<{ settings: AdminPlatformSettings }>(
      '/api/v1/admin/settings',
      {
        method: 'PUT',
        token: sessionToken,
        body: {
          defaultSamplingRatePercent: settings.defaultSamplingRatePercent,
          enforceTwoPersonReviewForEscalations: settings.enforceTwoPersonReviewForEscalations,
          supportedCurrencies: settings.supportedCurrencies,
        },
      },
    );
    if (res.ok && res.data) {
      setSettings(res.data.settings);
      pushToast({ tone: 'success', title: 'Platform settings updated' });
    }
  }

  const titles: Record<typeof view, string> = {
    disputes: 'Disputes & Escalations',
    support: 'Platform Support Queue',
    roles: 'Roles & Permissions Matrix',
    accounts: 'Account Management',
    audit_logs: 'Security Audit Logs',
    settings: 'Global Platform Settings',
    system_health: 'System Health & Diagnostics',
  };

  return (
    <AdminShell
      title={titles[view]}
      subtitle="Orvantis Group LLC governance controls, RBAC matrix, immutable session audit log, and health diagnostics."
    >
      {loading ? (
        <LoadingState label="Loading governance console..." />
      ) : view === 'disputes' ? (
        disputes.length === 0 ? (
          <EmptyState
            icon={<Scale className="w-6 h-6" />}
            title="No active disputes"
            description="Escalated contributor quality or time disputes appear here."
          />
        ) : (
          <div className="space-y-3">
            {disputes.map((d) => (
              <div key={d.id} className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#192448]">
                    {d.reference} · {d.partiesSummary}
                  </span>
                  <StatusTag label={d.status} tone="warning" />
                </div>
                <p className="text-xs text-[#737B91]">{d.summary}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {d.status === 'open' && <Button variant="secondary" size="sm" onClick={() => handleDisputeStatus(d.id, 'investigating')}>Start Investigation</Button>}
                  {(d.status === 'open' || d.status === 'investigating') && <Button variant="primary" size="sm" onClick={() => handleDisputeStatus(d.id, 'resolved')}>Resolve</Button>}
                  {d.status === 'resolved' && <Button variant="secondary" size="sm" onClick={() => handleDisputeStatus(d.id, 'closed')}>Close</Button>}
                </div>
              </div>
            ))}
          </div>
        )
      ) : view === 'support' ? (
        supportTickets.length === 0 ? (
          <EmptyState
            icon={<HelpCircle className="w-6 h-6" />}
            title="Support Operations Queue"
            description="Contributor and company support tickets routed via the Express backend appear here for specialist triage."
          />
        ) : (
          <div className="space-y-3">
            {supportTickets.map((ticket) => (
              <div key={ticket.id} className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#192448]">
                    {ticket.referenceNumber} · {ticket.subject}
                  </span>
                  <StatusTag label={ticket.status.replace(/_/g, ' ')} tone="lavender" />
                </div>
                <p className="text-xs text-[#737B91]">{ticket.category.replace(/_/g, ' ')} · {ticket.description}</p>
                <div className="space-y-1.5 pt-1">
                  {ticket.responses.map((r) => (
                    <div key={r.id} className="rounded-xl bg-[#F8F8FF] p-2 text-xs"><strong>{r.author}:</strong> {r.body}</div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {['submitted', 'draft_local_preview'].includes(ticket.status) && <Button variant="secondary" size="sm" onClick={() => handleSupportStatus(ticket.id, 'in_review')}>Mark In Review</Button>}
                  {ticket.status === 'in_review' && <Button variant="primary" size="sm" onClick={() => handleSupportStatus(ticket.id, 'resolved')}>Mark Resolved</Button>}
                </div>
                {ticket.status !== 'resolved' && (
                  <div className="flex gap-2 pt-1">
                    <input type="text" value={supportReply[ticket.id] || ''} onChange={(e) => setSupportReply((prev) => ({ ...prev, [ticket.id]: e.target.value }))} placeholder="Reply to company..." className="flex-1 rounded-xl border border-[#ECECF5] px-3 py-1.5 text-xs" />
                    <Button variant="secondary" size="sm" onClick={() => handleAdminSupportReply(ticket.id)}>Reply</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : view === 'roles' ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4.5 h-4.5 text-[#3B63F5]" />
            <h2 className="font-display text-base font-bold text-[#192448]">
              Enforced Platform &amp; Organization RBAC Roles
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {[
              ['Platform Admin', 'Server-issued role only. Cannot be self-assigned via registration.'],
              ['Company Owner / Admin', 'Full multi-tenant org lifecycle, billing, RBAC & project control.'],
              ['Company PM / Reviewer', 'Scoped to project authoring, talent invitations, and non-self QA approval.'],
            ].map(([name, desc]) => (
              <div key={name} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                <div className="font-bold text-[#192448]">{name}</div>
                <div className="text-[#737B91]">{desc}</div>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#192448]">Administrator Role Assignments</h3>
              <input type="text" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} placeholder="Filter by email or name" className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs" />
            </div>
            <p className="text-[11px] text-[#737B91]">Only a different administrator can grant or revoke your admin role. Every change is written to the audit log.</p>
            <div className="divide-y divide-[#ECECF5]">
              {roleUsers.filter((u) => !roleFilter || (u.email + ' ' + u.displayName).toLowerCase().includes(roleFilter.toLowerCase())).slice(0, 50).map((u) => (
                <div key={u.uid} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div><div className="font-semibold text-[#192448]">{u.displayName || 'Unnamed user'}</div><div className="text-[#737B91]">{u.email} · {u.accountType}</div></div>
                  <div className="flex items-center gap-2">
                    <StatusTag label={u.isAdmin ? 'admin' : 'standard'} tone={u.isAdmin ? 'lavender' : 'neutral'} />
                    {u.isAdmin && u.adminGrantedAt && <span className="text-[10px] text-[#737B91]">granted {new Date(u.adminGrantedAt).toLocaleDateString()}{u.adminGrantedBy ? ` by ${u.adminGrantedBy}` : ''}</span>}
                    {u.isAdmin ? <Button variant="secondary" size="sm" onClick={() => handleRoleChange(u.uid, false)}>Revoke Admin</Button> : (grantAuthorityAvailable ? <Button variant="secondary" size="sm" onClick={() => handleRoleChange(u.uid, true)}>Grant Admin</Button> : <span className="text-[10px] text-[#737B91]">Grant unavailable</span>)}
                  </div>
                </div>
              ))}
              {roleUsers.length === 0 && <p className="py-3 text-xs text-[#737B91]">No user accounts found.</p>}
            </div>
          </div>
        </div>
      ) : view === 'accounts' ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4.5 h-4.5 text-[#3B63F5]" />
            <h2 className="font-display text-base font-bold text-[#192448]">Account Management</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input type="text" value={accountQuery} onChange={(e) => setAccountQuery(e.target.value)} placeholder="Search by email, name or uid" className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs" />
            <select value={accountTypeFilter} onChange={(e) => setAccountTypeFilter(e.target.value)} className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs">
              <option value="">All types</option>
              <option value="contributor">Contributor</option>
              <option value="company">Company</option>
            </select>
            <select value={accountStatusFilter} onChange={(e) => setAccountStatusFilter(e.target.value)} className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs">
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
          <div className="divide-y divide-[#ECECF5] text-xs">
            {accountUsers.map((u) => (
              <div key={u.uid} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#192448]">{u.displayName || 'Unnamed user'}</div>
                  <div className="text-[#737B91]">{u.email} · {u.accountType} · {new Date(u.createdAt).toLocaleDateString()}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusTag label={u.accountStatus} tone={u.accountStatus === 'suspended' ? 'danger' : 'success'} />
                  {u.accountStatus === 'suspended' ? (
                    <Button variant="secondary" size="sm" onClick={() => handleReactivateAccount(u.uid)}>Reactivate</Button>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => handleSuspendAccount(u.uid)}>Suspend</Button>
                  )}
                </div>
              </div>
            ))}
            {accountUsers.length === 0 && <p className="py-3 text-xs text-[#737B91]">No accounts found.</p>}
          </div>
        </div>
      ) : view === 'audit_logs' ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScrollText className="w-4.5 h-4.5 text-[#7143EC]" />
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Audit Events ({auditTotal})
                </h2>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setAuditQuery('');
                  setAuditAction('');
                  setAuditActor('');
                  setAuditTarget('');
                  setAuditOrganization('');
                  setAuditFrom('');
                  setAuditTo('');
                  setAuditPage(1);
                  setSelectedAudit(null);
                }}
              >
                Clear Filters
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              <input
                type="search"
                aria-label="Search audit events"
                value={auditQuery}
                onChange={(e) => { setAuditQuery(e.target.value); setAuditPage(1); }}
                placeholder="Search summary, action, actor or request id"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5"
              />
              <input
                type="text"
                aria-label="Filter by event type"
                value={auditAction}
                onChange={(e) => { setAuditAction(e.target.value); setAuditPage(1); }}
                placeholder="Event type (exact, e.g. account_suspended)"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5"
              />
              <input
                type="text"
                aria-label="Filter by actor"
                value={auditActor}
                onChange={(e) => { setAuditActor(e.target.value); setAuditPage(1); }}
                placeholder="Actor email or user id"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5"
              />
              <input
                type="text"
                aria-label="Filter by target"
                value={auditTarget}
                onChange={(e) => { setAuditTarget(e.target.value); setAuditPage(1); }}
                placeholder="Target id"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5"
              />
              <input
                type="text"
                aria-label="Filter by organization"
                value={auditOrganization}
                onChange={(e) => { setAuditOrganization(e.target.value); setAuditPage(1); }}
                placeholder="Organization id"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5"
              />
              <div className="flex items-center gap-2">
                <label className="flex-1 space-y-0.5 text-[10px] text-[#737B91]">
                  From
                  <input
                    type="date"
                    aria-label="From date"
                    value={auditFrom}
                    onChange={(e) => { setAuditFrom(e.target.value); setAuditPage(1); }}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs text-[#192448]"
                  />
                </label>
                <label className="flex-1 space-y-0.5 text-[10px] text-[#737B91]">
                  To
                  <input
                    type="date"
                    aria-label="To date"
                    value={auditTo}
                    onChange={(e) => { setAuditTo(e.target.value); setAuditPage(1); }}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs text-[#192448]"
                  />
                </label>
              </div>
            </div>
            <div className="divide-y divide-[#ECECF5] text-xs">
              {auditLoading ? (
                <p className="py-4 text-[#737B91]">Loading audit events...</p>
              ) : auditLogs.length === 0 ? (
                <p className="py-4 text-[#737B91]">No audit events match these filters.</p>
              ) : auditLogs.map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedAudit(log)}
                  aria-label={`Open audit event ${log.action} ${log.targetId}`}
                  className={`w-full py-3 flex flex-wrap items-center justify-between gap-2 text-left rounded-lg px-2 hover:bg-[#F8F8FF] ${selectedAudit?.id === log.id ? 'bg-[#F8F8FF]' : ''}`}
                >
                  <div>
                    <span className="font-semibold text-[#192448]">{log.action}</span> ·{' '}
                    <span className="text-[#4C5570]">{log.summary}</span>
                  </div>
                  <span className="font-mono-data text-[#737B91]">
                    {log.actorRole} · {new Date(log.createdAt).toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#737B91]">
              <span>
                Page {auditPage} of {auditTotalPages} · {auditTotal} events · {auditPageSize} per page
              </span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Audit page size"
                  value={auditPageSize}
                  onChange={(e) => { setAuditPageSize(Number(e.target.value)); setAuditPage(1); }}
                  className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-2 py-1 text-xs"
                >
                  <option value={5}>5 per page</option>
                  <option value={10}>10 per page</option>
                  <option value={25}>25 per page</option>
                  <option value={50}>50 per page</option>
                </select>
                <Button variant="secondary" size="sm" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => Math.max(1, p - 1))}>
                  Previous
                </Button>
                <Button variant="secondary" size="sm" disabled={auditPage >= auditTotalPages} onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}>
                  Next
                </Button>
              </div>
            </div>
          </div>
          {selectedAudit && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#192448]">Event Details</h3>
                <Button variant="secondary" size="sm" onClick={() => setSelectedAudit(null)}>Close</Button>
              </div>
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div><dt className="text-[#737B91]">Operation</dt><dd className="font-semibold text-[#192448]">{selectedAudit.action}</dd></div>
                <div><dt className="text-[#737B91]">Timestamp</dt><dd className="font-mono-data text-[#192448]">{selectedAudit.createdAt}</dd></div>
                <div><dt className="text-[#737B91]">Actor</dt><dd className="text-[#192448]">{selectedAudit.actorEmail || selectedAudit.actorUid || 'unknown'} ({selectedAudit.actorRole || 'unknown'})</dd></div>
                <div><dt className="text-[#737B91]">Target</dt><dd className="text-[#192448]">{selectedAudit.targetType}:{selectedAudit.targetId}</dd></div>
                <div><dt className="text-[#737B91]">Request ID</dt><dd className="font-mono-data text-[#192448]">{selectedAudit.requestId || '—'}</dd></div>
                <div><dt className="text-[#737B91]">Summary</dt><dd className="text-[#192448]">{selectedAudit.summary}</dd></div>
              </dl>
              <div>
                <div className="text-[#737B91] mb-1">Metadata</div>
                <pre className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-[11px] font-mono-data text-[#192448] overflow-x-auto">
                  {JSON.stringify(selectedAudit.metadata || {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      ) : view === 'settings' && settings ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4 max-w-2xl">
          <div className="flex items-center gap-2">
            <Settings className="w-4.5 h-4.5 text-[#3B63F5]" />
            <h2 className="font-display text-base font-bold text-[#192448]">
              Governance &amp; QA Defaults
            </h2>
          </div>
          <div className="text-xs text-[#737B91]">
            Operating Entity: <strong className="text-[#192448]">{settings.operatingEntity}</strong>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#192448]">
              Default QA Sampling Rate (%)
            </span>
            <input
              type="number"
              min={5}
              max={100}
              value={settings.defaultSamplingRatePercent}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  defaultSamplingRatePercent: Number(e.target.value) || 25,
                })
              }
              className="w-36 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm font-mono-data"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-[#192448] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.enforceTwoPersonReviewForEscalations}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  enforceTwoPersonReviewForEscalations: e.target.checked,
                })
              }
            />
            Enforce independent reviewer separation for escalated deliverables
          </label>
          <Button variant="primary" size="sm" onClick={handleSaveSettings}>
            Save Governance Settings
          </Button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3 max-w-2xl">
          <div className="flex items-center gap-2">
            <Activity className="w-4.5 h-4.5 text-emerald-600" />
            <h2 className="font-display text-base font-bold text-[#192448]">
              Express Server Diagnostics (/api/health)
            </h2>
          </div>
          <pre className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs font-mono-data text-[#192448] overflow-x-auto">
            {JSON.stringify(healthInfo, null, 2)}
          </pre>
        </div>
      )}
    </AdminShell>
  );
}
