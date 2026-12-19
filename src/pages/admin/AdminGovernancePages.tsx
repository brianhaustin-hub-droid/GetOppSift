import React, { useEffect, useState } from 'react';
import {
  Activity,
  CreditCard,
  HelpCircle,
  KeyRound,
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

export function AdminFinancePages({
  tab = 'finance',
}: {
  tab?: 'finance' | 'payouts' | 'earnings';
}) {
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
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
            <div className="text-xs text-[#737B91]">Pending Disbursements</div>
            <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">USD 0.00</div>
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
              <StatusTag label="Standby (Unactivated)" tone="neutral" />
            </div>
          </div>
        </div>

        <EmptyState
          icon={<CreditCard className="w-6 h-6" />}
          title="No live financial transactions in preview"
          description="Approved contributor ledger entries and organization settlement batches populate here once live project billing is enabled."
        />
      </div>
    </AdminShell>
  );
}

export function AdminGovernancePages({
  view = 'disputes',
}: {
  view?: 'disputes' | 'support' | 'roles' | 'audit_logs' | 'settings' | 'system_health';
}) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [disputes, setDisputes] = useState<AdminDisputeRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEvent[]>([]);
  const [settings, setSettings] = useState<AdminPlatformSettings | null>(null);
  const [healthInfo, setHealthInfo] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [dispRes, logRes, setRes, hRes] = await Promise.all([
        platformApiFetch<{ disputes: AdminDisputeRecord[] }>('/api/v1/admin/disputes', {
          token: sessionToken,
        }),
        platformApiFetch<{ logs: AdminAuditEvent[] }>('/api/v1/admin/audit-logs', {
          token: sessionToken,
        }),
        platformApiFetch<{ settings: AdminPlatformSettings }>('/api/v1/admin/settings', {
          token: sessionToken,
        }),
        platformApiFetch<Record<string, unknown>>('/api/health'),
      ]);
      if (!cancelled) {
        setDisputes(dispRes.data?.disputes || []);
        setAuditLogs(logRes.data?.logs || []);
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
              </div>
            ))}
          </div>
        )
      ) : view === 'support' ? (
        <EmptyState
          icon={<HelpCircle className="w-6 h-6" />}
          title="Support Operations Queue"
          description="Contributor and company support tickets routed via the Express backend appear here for specialist triage."
        />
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
        </div>
      ) : view === 'audit_logs' ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ScrollText className="w-4.5 h-4.5 text-[#7143EC]" />
            <h2 className="font-display text-base font-bold text-[#192448]">
              Recent Audit Events ({auditLogs.length})
            </h2>
          </div>
          <div className="divide-y divide-[#ECECF5] text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[#192448]">{log.action}</span> ·{' '}
                  <span className="text-[#4C5570]">{log.summary}</span>
                </div>
                <span className="font-mono-data text-[#737B91]">
                  {log.actorRole} · {log.requestId}
                </span>
              </div>
            ))}
          </div>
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
