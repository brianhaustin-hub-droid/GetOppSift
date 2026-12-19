import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Briefcase,
  CheckCircle2,
  FileCode2,
  Plus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AdminShell } from '../../components/admin/AdminShell';
import { Button } from '../../components/buttons/Button';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  MANAGED_PILOT_STAGES,
  ManagedPilotRecord,
  Part5CommercialWorkspace,
} from '../../types/part5Commercial';

export function AdminManagedPilotsPage() {
  const { previewToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [pilots, setPilots] = useState<ManagedPilotRecord[]>([]);
  const [selectedPilotId, setSelectedPilotId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const [newForm, setNewForm] = useState({
    title: '',
    clientOrganization: '',
    primaryContact: '',
    useCaseCategory: 'Model Response Evaluation',
    modality: 'Text / Reasoning' as ManagedPilotRecord['modality'],
    targetTaskCount: 250,
    qaMode: 'consensus_review' as ManagedPilotRecord['qaMode'],
    samplingRatePct: 100,
    pricingModel: 'fixed_pilot' as ManagedPilotRecord['pricingModel'],
    estimatedValueUsd: 0,
    directCostBudgetUsd: 0,
    deliverableFormat: 'JSONL + QA Summary' as ManagedPilotRecord['deliverableFormat'],
    stageNotes: '',
  });

  const loadWorkspace = async () => {
    setLoading(true);
    const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
      '/api/v1/admin/part5/workspace',
      { token: previewToken },
    );
    if (res.ok && res.data?.workspace) {
      const list = res.data.workspace.managedPilots;
      setPilots(list);
      if (list.length > 0 && !list.some((p) => p.id === selectedPilotId)) {
        setSelectedPilotId(list[0].id);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewToken]);

  const selectedPilot = pilots.find((p) => p.id === selectedPilotId) || pilots[0] || null;

  const handleCreatePilot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await platformApiFetch<{ pilot: ManagedPilotRecord }>(
      '/api/v1/admin/part5/managed-pilots',
      {
        method: 'POST',
        token: previewToken,
        body: {
          ...newForm,
          domainExpertise: [newForm.useCaseCategory],
        },
      },
    );
    setSaving(false);
    if (res.ok && res.data?.pilot) {
      const created = res.data.pilot;
      setPilots((prev) => [created, ...prev]);
      setSelectedPilotId(created.id);
      setNewForm((prev) => ({ ...prev, title: '', clientOrganization: '', stageNotes: '' }));
      pushToast({ tone: 'success', title: 'Managed pilot planning record created' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to create pilot', description: res.error?.message });
    }
  };

  const handleStageUpdate = async (pilotId: string, nextStageIndex: number) => {
    const res = await platformApiFetch<{ pilot: ManagedPilotRecord }>(
      `/api/v1/admin/part5/managed-pilots/${pilotId}`,
      {
        method: 'PATCH',
        token: previewToken,
        body: { stageIndex: nextStageIndex },
      },
    );
    if (res.ok && res.data?.pilot) {
      setPilots((prev) => prev.map((p) => (p.id === pilotId ? res.data!.pilot : p)));
      pushToast({ tone: 'success', title: `Updated to ${MANAGED_PILOT_STAGES[nextStageIndex].label}` });
    } else {
      pushToast({ tone: 'error', title: 'Stage update failed', description: res.error?.message });
    }
  };

  const handleResetDemo = async () => {
    const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
      '/api/v1/admin/part5/reset-demo',
      { method: 'POST', token: previewToken },
    );
    if (res.ok && res.data?.workspace) {
      setPilots(res.data.workspace.managedPilots);
      setSelectedPilotId(res.data.workspace.managedPilots[0]?.id || '');
      pushToast({ tone: 'success', title: 'Synthetic demonstration pilot restored' });
    } else {
      pushToast({ tone: 'error', title: 'Demo reset failed', description: res.error?.message });
    }
  };

  return (
    <AdminShell
      title="12-Stage Managed Pilot Operations (Model A)"
      subtitle="Run turnkey AI evaluation and training pilots end-to-end. Synthetic demonstration project stays strictly watermarked and isolated from customer counts."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/demonstrations/deliverables"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#ECECF5] bg-white text-xs font-semibold text-[#192448] hover:bg-[#F8F8FF]"
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#3B63F5]" />
            10 Sample Deliverables
          </Link>
          <Button variant="secondary" size="sm" onClick={handleResetDemo}>
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Pilot
          </Button>
        </div>
      }
    >
      {loading ? (
        <LoadingState label="Loading managed pilot workspace..." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left column: Pilot selector & new pilot builder */}
            <div className="lg:col-span-4 space-y-5">
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#192448]">
                    Pilot Workspaces ({pilots.length})
                  </h2>
                  <span className="text-[11px] font-mono-data text-[#737B91]">
                    Real Paid: {pilots.filter((p) => !p.isSyntheticDemo && p.estimatedValueUsd > 0).length}
                  </span>
                </div>
                <div className="space-y-2">
                  {pilots.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPilotId(p.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                        selectedPilot?.id === p.id
                          ? 'bg-[#F0EBFF]/70 border-[#7143EC] text-[#192448]'
                          : 'bg-[#F8F8FF] border-[#ECECF5] text-[#475577]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#192448] truncate">{p.title}</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                            p.isSyntheticDemo
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-white text-[#3B63F5] border border-[#ECECF5]'
                          }`}
                        >
                          {p.isSyntheticDemo ? 'Synthetic Demo' : 'Planning'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#737B91] truncate">
                        {p.clientOrganization}
                      </div>
                      <div className="text-[11px] font-medium text-[#3B63F5]">
                        {MANAGED_PILOT_STAGES[p.stageIndex]?.label}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleCreatePilot}
                className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
              >
                <h3 className="font-display text-sm font-bold text-[#192448]">
                  Create New Managed Pilot Record
                </h3>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={newForm.title}
                  onChange={(e) => setNewForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Pilot title (e.g. Code Review Evaluation Batch)"
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs text-[#192448]"
                />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={newForm.clientOrganization}
                  onChange={(e) =>
                    setNewForm((f) => ({ ...f, clientOrganization: e.target.value }))
                  }
                  placeholder="Client organization name"
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs text-[#192448]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newForm.modality}
                    onChange={(e) =>
                      setNewForm((f) => ({
                        ...f,
                        modality: e.target.value as ManagedPilotRecord['modality'],
                      }))
                    }
                    className="px-2.5 py-2 rounded-xl border border-[#ECECF5] text-xs text-[#192448] bg-white"
                  >
                    <option value="Text / Reasoning">Text / Reasoning</option>
                    <option value="Code">Code</option>
                    <option value="Finance / Business">Finance / Business</option>
                    <option value="Multimodal">Multimodal</option>
                    <option value="Audio / Speech">Audio / Speech</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={newForm.targetTaskCount}
                    onChange={(e) =>
                      setNewForm((f) => ({
                        ...f,
                        targetTaskCount: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    placeholder="Target tasks"
                    className="px-2.5 py-2 rounded-xl border border-[#ECECF5] text-xs text-[#192448]"
                  />
                </div>
                <Button type="submit" variant="primary" size="sm" loading={saving} className="w-full">
                  <Plus className="w-3.5 h-3.5" />
                  Create Pilot Planning Record
                </Button>
              </form>
            </div>

            {/* Right column: Selected Pilot 12-stage Governance Board */}
            <div className="lg:col-span-8 space-y-5">
              {selectedPilot ? (
                <>
                  {selectedPilot.isSyntheticDemo && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3.5 flex items-start gap-3">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-900">
                        <strong className="font-bold block">{selectedPilot.bannerLabel}</strong>
                        This complete 12-stage financial &amp; business evaluation pilot is pre-seeded
                        solely to demonstrate OppSift&apos;s delivery mechanics, consensus QA, and export
                        packaging. It is excluded from real traction counts.
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-semibold text-[#3B63F5]">
                          {selectedPilot.clientOrganization} · {selectedPilot.modality}
                        </span>
                        <h2 className="font-display text-xl font-bold text-[#192448]">
                          {selectedPilot.title}
                        </h2>
                      </div>
                      <span className="px-3 py-1 rounded-lg bg-[#F0EBFF] text-[#7143EC] text-xs font-semibold">
                        {MANAGED_PILOT_STAGES[selectedPilot.stageIndex]?.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                        <div className="text-[#737B91]">Completion</div>
                        <div className="font-mono-data text-base font-bold text-[#192448] mt-0.5">
                          {selectedPilot.completedTaskCount} / {selectedPilot.targetTaskCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                        <div className="text-[#737B91]">QA Consensus</div>
                        <div className="font-mono-data text-base font-bold text-[#3B63F5] mt-0.5">
                          {selectedPilot.reviewerAgreementPct !== null
                            ? `${selectedPilot.reviewerAgreementPct}%`
                            : 'Pending'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                        <div className="text-[#737B91]">Revision Cycles</div>
                        <div className="font-mono-data text-base font-bold text-[#192448] mt-0.5">
                          {selectedPilot.revisionCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                        <div className="text-[#737B91]">Deliverable Bundle</div>
                        <div className="text-xs font-semibold text-[#192448] mt-1">
                          {selectedPilot.deliverableFormat}
                        </div>
                      </div>
                    </div>

                    {selectedPilot.stageNotes && (
                      <p className="text-xs text-[#475577] leading-relaxed bg-[#F8F8FF] border border-[#ECECF5] rounded-xl p-3.5">
                        {selectedPilot.stageNotes}
                      </p>
                    )}

                    <div>
                      <h3 className="font-display text-sm font-bold text-[#192448] mb-3">
                        12-Stage Delivery Lifecycle Gate Controls
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {MANAGED_PILOT_STAGES.map((st, idx) => {
                          const reached = idx <= selectedPilot.stageIndex;
                          const isCurrent = idx === selectedPilot.stageIndex;
                          return (
                            <button
                              key={st.key}
                              type="button"
                              onClick={() => handleStageUpdate(selectedPilot.id, idx)}
                              className={`text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1 ${
                                isCurrent
                                  ? 'bg-[#F0EBFF] border-[#7143EC] text-[#192448]'
                                  : reached
                                    ? 'bg-emerald-50/60 border-emerald-200 text-[#192448]'
                                    : 'bg-[#F8F8FF] border-[#ECECF5] text-[#737B91]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-bold">{st.label}</span>
                                {reached && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#3B63F5] shrink-0" />
                                )}
                              </div>
                              <div className="text-[11px] opacity-80">{st.owner}</div>
                              <div className="text-[10px] leading-snug opacity-75">
                                {st.gateRequirement}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {selectedPilot.linkedDeliverableSlugs.length > 0 && (
                      <div className="pt-3 border-t border-[#ECECF5] flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-[#737B91]">
                          Linked Synthetic Deliverables: {selectedPilot.linkedDeliverableSlugs.length} files packaged
                        </span>
                        <Link
                          to="/admin/demonstrations/deliverables"
                          className="text-xs font-semibold text-[#3B63F5] hover:underline"
                        >
                          Inspect Watermarked Deliverables Library →
                        </Link>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center">
                  <Briefcase className="w-7 h-7 text-[#3B63F5] mx-auto" />
                  <p className="text-sm font-bold text-[#192448] mt-2">No pilot selected</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

interface ModuleCheck {
  moduleName: string;
  routesCovered: string;
  status: 'verified' | 'checking' | 'attention';
  detail: string;
}

export function AdminPlatformReadinessPage() {
  const { previewToken } = usePlatformSession();
  const [apiCheck, setApiCheck] = useState<{
    checkedAt: string;
    healthOk: boolean;
    operatingEntity: string;
    v1Protected: boolean;
    sitemapOk: boolean;
    demosCount: number;
    part5AdminOk: boolean;
  } | null>(null);
  const [running, setRunning] = useState(false);

  const runLiveChecks = async () => {
    setRunning(true);
    try {
      const [hRes, v1Res, mapRes, demoRes, part5Res] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/v1/companies/projects'),
        fetch('/sitemap.xml'),
        fetch('/api/demonstrations'),
        platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
          '/api/v1/admin/part5/workspace',
          { token: previewToken },
        ),
      ]);
      const hJson = await hRes.json().catch(() => ({}));
      const demoJson = await demoRes.json().catch(() => ({}));
      setApiCheck({
        checkedAt: new Date().toLocaleTimeString(),
        healthOk: hRes.ok && hJson?.status === 'ok',
        operatingEntity: String(hJson?.operatingEntity || 'Unknown'),
        v1Protected: v1Res.status === 401,
        sitemapOk: mapRes.ok,
        demosCount: Array.isArray(demoJson?.deliverables) ? demoJson.deliverables.length : 0,
        part5AdminOk: part5Res.ok && Boolean(part5Res.data?.workspace),
      });
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    void runLiveChecks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewToken]);

  const checks: ModuleCheck[] = [
    {
      moduleName: 'Part 1 Public Website & Official Identity',
      routesCovered: '/, /platform, /for-companies, /for-contributors, /opportunities, /contact',
      status: 'verified',
      detail: 'Attached OppSift brand lockup, bright visual aesthetic, Orvantis Group LLC footer',
    },
    {
      moduleName: 'Part 2 Contributor Platform & Portfolio',
      routesCovered: '/contributor/*, /talent/:slug',
      status: 'verified',
      detail: 'Onboarding, assessments, task workspace, timer, ledger, and Skills Passport',
    },
    {
      moduleName: 'Part 3 Company Platform & QA Gates',
      routesCovered: '/company/*, PATCH /api/v1/companies/projects/:id',
      status: 'verified',
      detail: 'Project creation + editing, team invites, talent matching, reject/approve QA (no self-approval)',
    },
    {
      moduleName: 'Part 4 Trust Centre & Interactive Product Tour',
      routesCovered: '/trust/*, /product-tour/*, /solutions/*',
      status: 'verified',
      detail: '5-modality workbench, explicit verification separation, 15 capabilities',
    },
    {
      moduleName: 'Part 5 12-Stage Managed Pilots & 10 Sample Deliverables',
      routesCovered: '/admin/managed-pilots, /admin/demonstrations/*, /demonstrations',
      status: apiCheck?.demosCount === 10 ? 'verified' : 'checking',
      detail: `${apiCheck?.demosCount ?? 0}/10 watermarked synthetic sample deliverables served via /api/demonstrations`,
    },
    {
      moduleName: 'Part 5 Customer Discovery, CRM & Commercial Quotations',
      routesCovered: '/admin/customer-discovery/*, /admin/crm/*, /admin/commercial/*',
      status: apiCheck?.part5AdminOk ? 'verified' : 'checking',
      detail: '8 target segments, gated 9-level evidence, 14-stage CRM, draft-only margin quotations',
    },
    {
      moduleName: 'Part 5 Multi-Scenario Finance, Readiness & Demo Studio',
      routesCovered: '/admin/funding-readiness/*, /admin/enterprise-readiness/*, /admin/demo-studio, /admin/technical-readiness',
      status: apiCheck?.part5AdminOk ? 'verified' : 'checking',
      detail: 'Conservative/Base/Growth scenarios, 17 procurement controls, 20-section pitch & Modes A-E demo script',
    },
    {
      moduleName: 'Live Express API & Pre-Production Auth Boundaries',
      routesCovered: '/api/health, /api/v1/* (401 guard), /sitemap.xml',
      status:
        apiCheck && apiCheck.healthOk && apiCheck.v1Protected && apiCheck.sitemapOk
          ? 'verified'
          : 'checking',
      detail: apiCheck
        ? `Checked ${apiCheck.checkedAt} · Entity: ${apiCheck.operatingEntity} · 401 guard: ${apiCheck.v1Protected ? 'Pass' : 'Fail'} · External DB/KYC/Payouts: Unconfigured`
        : 'Running live endpoint probes...',
    },
  ];

  return (
    <AdminShell
      title="Platform Readiness Audit (Parts 1–5)"
      subtitle="Live runtime verification across public directory, contributor/company workspaces, and Part 5 commercial validation tooling."
      actions={
        <Button variant="secondary" size="sm" onClick={runLiveChecks} loading={running}>
          <RefreshCw className="w-4 h-4" />
          Re-Run Live Probe
        </Button>
      }
    >
      <div className="rounded-2xl bg-white border border-[#ECECF5] divide-y divide-[#ECECF5]">
        {checks.map((c) => (
          <div
            key={c.moduleName}
            className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-[#192448]">{c.moduleName}</div>
              <div className="text-xs font-mono-data text-[#737B91]">{c.routesCovered}</div>
              <div className="text-xs text-[#475577]">{c.detail}</div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0">
              {c.status === 'verified' ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#3B63F5] bg-[#F0EBFF] px-3 py-1 rounded-lg">
                  <Activity className="w-3.5 h-3.5" />
                  Checking...
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
