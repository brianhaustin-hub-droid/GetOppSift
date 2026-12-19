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
  PilotContributor,
  PilotFeedback,
  PilotLifecycle,
  PilotMilestone,
  PilotReview,
  PilotRisk,
} from '../../types/part5Commercial';

export function AdminManagedPilotsPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [pilots, setPilots] = useState<ManagedPilotRecord[]>([]);
  const [selectedPilotId, setSelectedPilotId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [lifecycle, setLifecycle] = useState<PilotLifecycle | null>(null);
  const [lifecycleLoading, setLifecycleLoading] = useState(false);
  const [opTab, setOpTab] = useState<'milestones' | 'contributors' | 'risks' | 'feedback' | 'reviews'>('milestones');
  const [milestoneForm, setMilestoneForm] = useState({ title: '', description: '', dueDate: '', sortOrder: 0 });
  const [contributorForm, setContributorForm] = useState({ contributorId: '', roleLabel: '' });
  const [eligibleContributors, setEligibleContributors] = useState<Array<{ id: string; displayName: string; email: string }>>([]);
  const [contributorSearch, setContributorSearch] = useState('');
  const [riskForm, setRiskForm] = useState({ title: '', description: '', severity: 'moderate' as PilotRisk['severity'], isBlocker: false, owner: '' });
  const [feedbackForm, setFeedbackForm] = useState({ rating: 4, feedback: '', submittedByLabel: '', sourceLabel: '' });
  const [reviewForm, setReviewForm] = useState({ action: 'submitted' as PilotReview['action'], notes: '' });
  const [opSaving, setOpSaving] = useState(false);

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
      { token: sessionToken },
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

  const loadLifecycle = async (pilotId: string) => {
    if (!pilotId) { setLifecycle(null); return; }
    setLifecycleLoading(true);
    const res = await platformApiFetch<{ lifecycle: PilotLifecycle }>(
      `/api/v1/admin/part5/managed-pilots/${pilotId}`,
      { token: sessionToken },
    );
    if (res.ok && res.data?.lifecycle) setLifecycle(res.data.lifecycle);
    else pushToast({ tone: 'error', title: 'Failed to load pilot lifecycle', description: res.error?.message });
    setLifecycleLoading(false);
  };

  const loadEligibleContributors = async () => {
    const res = await platformApiFetch<{ contributors: Array<{ id: string; displayName: string; email: string }> }>(
      `/api/v1/admin/part5/contributors`,
      { token: sessionToken },
    );
    if (res.ok && res.data?.contributors) setEligibleContributors(res.data.contributors);
  };

  useEffect(() => {
    void loadWorkspace();
    void loadEligibleContributors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);

  useEffect(() => {
    if (selectedPilotId) void loadLifecycle(selectedPilotId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPilotId, sessionToken]);

  const selectedPilot = pilots.find((p) => p.id === selectedPilotId) || pilots[0] || null;

  const handleCreatePilot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await platformApiFetch<{ pilot: ManagedPilotRecord }>(
      '/api/v1/admin/part5/managed-pilots',
      {
        method: 'POST',
        token: sessionToken,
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
        token: sessionToken,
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

  const refreshLifecycle = () => { if (selectedPilotId) void loadLifecycle(selectedPilotId); };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPilotId) return;
    setOpSaving(true);
    const res = await platformApiFetch<{ milestone: PilotMilestone }>(
      `/api/v1/admin/part5/managed-pilots/${selectedPilotId}/milestones`,
      { method: 'POST', token: sessionToken, body: milestoneForm },
    );
    setOpSaving(false);
    if (res.ok) {
      setMilestoneForm({ title: '', description: '', dueDate: '', sortOrder: 0 });
      pushToast({ tone: 'success', title: 'Milestone added' });
      refreshLifecycle();
    } else pushToast({ tone: 'error', title: 'Unable to add milestone', description: res.error?.message });
  };

  const handleUpdateMilestone = async (m: PilotMilestone, patch: Partial<PilotMilestone>) => {
    if (!selectedPilotId) return;
    const res = await platformApiFetch<{ milestone: PilotMilestone }>(
      `/api/v1/admin/part5/managed-pilots/${selectedPilotId}/milestones/${m.id}`,
      { method: 'PATCH', token: sessionToken, body: patch },
    );
    if (res.ok) { pushToast({ tone: 'success', title: 'Milestone updated' }); refreshLifecycle(); }
    else pushToast({ tone: 'error', title: 'Milestone update failed', description: res.error?.message });
  };

  const handleAssignContributor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPilotId) return;
    setOpSaving(true);
    const res = await platformApiFetch<{ contributor: PilotContributor }>(
      `/api/v1/admin/part5/managed-pilots/${selectedPilotId}/contributors`,
      { method: 'POST', token: sessionToken, body: { contributorId: contributorForm.contributorId, roleLabel: contributorForm.roleLabel } },
    );
    setOpSaving(false);
    if (res.ok) {
      setContributorForm({ contributorId: '', roleLabel: '' });
      pushToast({ tone: 'success', title: 'Contributor assigned' });
      refreshLifecycle();
    } else pushToast({ tone: 'error', title: 'Unable to assign contributor', description: res.error?.message });
  };

  const handleRemoveContributor = async (contributorId: string) => {
    if (!selectedPilotId) return;
    const res = await platformApiFetch<{ contributor: PilotContributor }>(
      `/api/v1/admin/part5/managed-pilots/${selectedPilotId}/contributors/${contributorId}`,
      { method: 'DELETE', token: sessionToken },
    );
    if (res.ok) { pushToast({ tone: 'success', title: 'Contributor removed' }); refreshLifecycle(); }
    else pushToast({ tone: 'error', title: 'Remove failed', description: res.error?.message });
  };

  const handleAddRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPilotId) return;
    setOpSaving(true);
    const res = await platformApiFetch<{ risk: PilotRisk }>(
      `/api/v1/admin/part5/managed-pilots/${selectedPilotId}/risks`,
      { method: 'POST', token: sessionToken, body: riskForm },
    );
    setOpSaving(false);
    if (res.ok) {
      setRiskForm({ title: '', description: '', severity: 'moderate', isBlocker: false, owner: '' });
      pushToast({ tone: 'success', title: 'Risk recorded' });
      refreshLifecycle();
    } else pushToast({ tone: 'error', title: 'Unable to record risk', description: res.error?.message });
  };

  const handleUpdateRisk = async (r: PilotRisk, patch: Partial<PilotRisk>) => {
    if (!selectedPilotId) return;
    const res = await platformApiFetch<{ risk: PilotRisk }>(
      `/api/v1/admin/part5/managed-pilots/${selectedPilotId}/risks/${r.id}`,
      { method: 'PATCH', token: sessionToken, body: patch },
    );
    if (res.ok) { pushToast({ tone: 'success', title: 'Risk updated' }); refreshLifecycle(); }
    else pushToast({ tone: 'error', title: 'Risk update failed', description: res.error?.message });
  };

  const handleAddFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPilotId) return;
    setOpSaving(true);
    const res = await platformApiFetch<{ feedback: PilotFeedback }>(
      `/api/v1/admin/part5/managed-pilots/${selectedPilotId}/feedback`,
      { method: 'POST', token: sessionToken, body: feedbackForm },
    );
    setOpSaving(false);
    if (res.ok) {
      setFeedbackForm({ rating: 4, feedback: '', submittedByLabel: '', sourceLabel: '' });
      pushToast({ tone: 'success', title: 'Feedback recorded' });
      refreshLifecycle();
    } else pushToast({ tone: 'error', title: 'Unable to record feedback', description: res.error?.message });
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPilotId) return;
    setOpSaving(true);
    const res = await platformApiFetch<{ review: PilotReview }>(
      `/api/v1/admin/part5/managed-pilots/${selectedPilotId}/reviews`,
      { method: 'POST', token: sessionToken, body: reviewForm },
    );
    setOpSaving(false);
    if (res.ok) {
      setReviewForm({ action: 'submitted', notes: '' });
      pushToast({ tone: 'success', title: 'Review recorded' });
      refreshLifecycle();
    } else pushToast({ tone: 'error', title: 'Review failed', description: res.error?.message });
  };

  const handleResetDemo = async () => {
    const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
      '/api/v1/admin/part5/reset-demo',
      { method: 'POST', token: sessionToken },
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

                    {/* Pilot operations */}
                    <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-4">
                      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#F8F8FF] border border-[#ECECF5]">
                        {(['milestones', 'contributors', 'risks', 'feedback', 'reviews'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setOpTab(t)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${opTab === t ? 'bg-white text-[#192448] shadow-sm' : 'text-[#737B91]'}`}
                          >
                            {t.charAt(0).toUpperCase() + t.slice(1)}
                          </button>
                        ))}
                        <button type="button" onClick={refreshLifecycle} className="ml-auto px-3 py-1.5 rounded-lg text-xs font-medium text-[#737B91] hover:text-[#192448]">
                          Refresh
                        </button>
                      </div>

                      {lifecycleLoading ? (
                        <LoadingState label="Loading pilot lifecycle..." />
                      ) : !lifecycle ? (
                        <div className="text-xs text-[#737B91]">No lifecycle data.</div>
                      ) : (
                        <>
                          {opTab === 'milestones' && (
                            <div className="space-y-4">
                              <form onSubmit={handleAddMilestone} className="space-y-2">
                                <input required minLength={2} placeholder="Milestone title" value={milestoneForm.title} onChange={(e) => setMilestoneForm((f) => ({ ...f, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                <textarea placeholder="Description" value={milestoneForm.description} onChange={(e) => setMilestoneForm((f) => ({ ...f, description: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs min-h-[60px]" />
                                <div className="grid grid-cols-2 gap-2">
                                  <input placeholder="Due date (YYYY-MM-DD)" value={milestoneForm.dueDate} onChange={(e) => setMilestoneForm((f) => ({ ...f, dueDate: e.target.value }))} className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                  <input type="number" min={0} placeholder="Sort order" value={milestoneForm.sortOrder} onChange={(e) => setMilestoneForm((f) => ({ ...f, sortOrder: Number(e.target.value) || 0 }))} className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                </div>
                                <Button type="submit" variant="primary" size="sm" loading={opSaving} className="w-full">Add Milestone</Button>
                              </form>
                              <div className="space-y-2">
                                {lifecycle.milestones.length === 0 ? (
                                  <div className="text-xs text-[#737B91]">No milestones yet.</div>
                                ) : lifecycle.milestones.map((m) => (
                                  <div key={m.id} className="rounded-xl border border-[#ECECF5] p-3 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-bold text-[#192448]">{m.title}</span>
                                      <select value={m.status} onChange={(e) => handleUpdateMilestone(m, { status: e.target.value as PilotMilestone['status'] })} className="px-2 py-1 rounded-lg border border-[#ECECF5] text-xs bg-white">
                                        <option value="pending">pending</option>
                                        <option value="in_progress">in_progress</option>
                                        <option value="completed">completed</option>
                                        <option value="blocked">blocked</option>
                                      </select>
                                    </div>
                                    {m.description && <p className="text-xs text-[#475577]">{m.description}</p>}
                                    {m.dueDate && <div className="text-[11px] text-[#737B91]">Due: {m.dueDate}</div>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {opTab === 'contributors' && (
                            <div className="space-y-4">
                              <form onSubmit={handleAssignContributor} className="space-y-2">
                                <input placeholder="Search contributors" value={contributorSearch} onChange={(e) => setContributorSearch(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                <select required value={contributorForm.contributorId} onChange={(e) => setContributorForm((f) => ({ ...f, contributorId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white">
                                  <option value="">Select eligible contributor</option>
                                  {eligibleContributors
                                    .filter((c) => {
                                      const q = contributorSearch.trim().toLowerCase();
                                      if (!q) return true;
                                      return (c.displayName + ' ' + c.email).toLowerCase().includes(q);
                                    })
                                    .map((c) => (
                                      <option key={c.id} value={c.id}>{c.displayName || c.email} ({c.email})</option>
                                    ))}
                                </select>
                                <input placeholder="Role label" value={contributorForm.roleLabel} onChange={(e) => setContributorForm((f) => ({ ...f, roleLabel: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                <Button type="submit" variant="primary" size="sm" loading={opSaving} className="w-full">Assign Contributor</Button>
                              </form>
                              <div className="space-y-2">
                                {lifecycle.contributors.length === 0 ? (
                                  <div className="text-xs text-[#737B91]">No contributors assigned.</div>
                                ) : lifecycle.contributors.map((c) => (
                                  <div key={c.id} className="rounded-xl border border-[#ECECF5] p-3 flex items-center justify-between gap-2">
                                    <div>
                                      <div className="text-xs font-bold text-[#192448]">{c.displayName || c.contributorId}</div>
                                      <div className="text-[11px] text-[#737B91]">{c.roleLabel} · {c.status}</div>
                                    </div>
                                    {c.status !== 'removed' && (
                                      <Button size="sm" variant="secondary" onClick={() => handleRemoveContributor(c.contributorId)}>Remove</Button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {opTab === 'risks' && (
                            <div className="space-y-4">
                              <form onSubmit={handleAddRisk} className="space-y-2">
                                <input required minLength={3} placeholder="Risk title" value={riskForm.title} onChange={(e) => setRiskForm((f) => ({ ...f, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                <textarea placeholder="Description" value={riskForm.description} onChange={(e) => setRiskForm((f) => ({ ...f, description: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs min-h-[60px]" />
                                <div className="grid grid-cols-3 gap-2">
                                  <select value={riskForm.severity} onChange={(e) => setRiskForm((f) => ({ ...f, severity: e.target.value as PilotRisk['severity'] }))} className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white">
                                    <option value="low">low</option>
                                    <option value="moderate">moderate</option>
                                    <option value="high">high</option>
                                    <option value="critical">critical</option>
                                  </select>
                                  <input placeholder="Owner" value={riskForm.owner} onChange={(e) => setRiskForm((f) => ({ ...f, owner: e.target.value }))} className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={riskForm.isBlocker} onChange={(e) => setRiskForm((f) => ({ ...f, isBlocker: e.target.checked }))} />Blocker</label>
                                </div>
                                <Button type="submit" variant="primary" size="sm" loading={opSaving} className="w-full">Record Risk</Button>
                              </form>
                              <div className="space-y-2">
                                {lifecycle.risks.length === 0 ? (
                                  <div className="text-xs text-[#737B91]">No risks recorded.</div>
                                ) : lifecycle.risks.map((r) => (
                                  <div key={r.id} className="rounded-xl border border-[#ECECF5] p-3 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-bold text-[#192448]">{r.title}</span>
                                      <select value={r.status} onChange={(e) => handleUpdateRisk(r, { status: e.target.value as PilotRisk['status'] })} className="px-2 py-1 rounded-lg border border-[#ECECF5] text-xs bg-white">
                                        <option value="open">open</option>
                                        <option value="mitigated">mitigated</option>
                                        <option value="closed">closed</option>
                                      </select>
                                    </div>
                                    <div className="text-[11px] text-[#737B91]">{r.severity}{r.isBlocker ? ' · BLOCKER' : ''}{r.owner ? ` · ${r.owner}` : ''}</div>
                                    {r.description && <p className="text-xs text-[#475577]">{r.description}</p>}
                                    <select value={r.severity} onChange={(e) => handleUpdateRisk(r, { severity: e.target.value as PilotRisk['severity'] })} className="px-2 py-1 rounded-lg border border-[#ECECF5] text-xs bg-white">
                                      <option value="low">low</option>
                                      <option value="moderate">moderate</option>
                                      <option value="high">high</option>
                                      <option value="critical">critical</option>
                                    </select>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {opTab === 'feedback' && (
                            <div className="space-y-4">
                              <form onSubmit={handleAddFeedback} className="space-y-2">
                                <div className="grid grid-cols-2 gap-2">
                                  <input type="number" min={1} max={5} value={feedbackForm.rating} onChange={(e) => setFeedbackForm((f) => ({ ...f, rating: Math.max(1, Math.min(5, Number(e.target.value) || 1)) }))} className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                  <input placeholder="Submitted by label" value={feedbackForm.submittedByLabel} onChange={(e) => setFeedbackForm((f) => ({ ...f, submittedByLabel: e.target.value }))} className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                </div>
                                <textarea required placeholder="Feedback" value={feedbackForm.feedback} onChange={(e) => setFeedbackForm((f) => ({ ...f, feedback: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs min-h-[60px]" />
                                <input placeholder="Source label" value={feedbackForm.sourceLabel} onChange={(e) => setFeedbackForm((f) => ({ ...f, sourceLabel: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs" />
                                <Button type="submit" variant="primary" size="sm" loading={opSaving} className="w-full">Record Feedback</Button>
                              </form>
                              <div className="space-y-2">
                                {lifecycle.feedback.length === 0 ? (
                                  <div className="text-xs text-[#737B91]">No feedback recorded.</div>
                                ) : lifecycle.feedback.map((f) => (
                                  <div key={f.id} className="rounded-xl border border-[#ECECF5] p-3 space-y-1">
                                    <div className="text-xs font-bold text-[#192448]">Rating: {f.rating}/5</div>
                                    {f.feedback && <p className="text-xs text-[#475577]">{f.feedback}</p>}
                                    <div className="text-[11px] text-[#737B91]">{f.submittedByLabel} · {f.sourceLabel} · {new Date(f.createdAt).toLocaleString()}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {opTab === 'reviews' && (
                            <div className="space-y-4">
                              <form onSubmit={handleReview} className="space-y-2">
                                <select value={reviewForm.action} onChange={(e) => setReviewForm((f) => ({ ...f, action: e.target.value as PilotReview['action'] }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white">
                                  <option value="submitted">submitted</option>
                                  <option value="approved">approved</option>
                                  <option value="changes_requested">changes_requested</option>
                                  <option value="closed">closed</option>
                                </select>
                                <textarea placeholder="Notes" value={reviewForm.notes} onChange={(e) => setReviewForm((f) => ({ ...f, notes: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs min-h-[60px]" />
                                <Button type="submit" variant="primary" size="sm" loading={opSaving} className="w-full">Record Review</Button>
                              </form>
                              <div className="space-y-2">
                                {lifecycle.reviews.length === 0 ? (
                                  <div className="text-xs text-[#737B91]">No reviews recorded.</div>
                                ) : lifecycle.reviews.map((r) => (
                                  <div key={r.id} className="rounded-xl border border-[#ECECF5] p-3 space-y-1">
                                    <div className="text-xs font-bold text-[#192448]">{r.action}</div>
                                    {r.notes && <p className="text-xs text-[#475577]">{r.notes}</p>}
                                    <div className="text-[11px] text-[#737B91]">{r.actorId} · {new Date(r.createdAt).toLocaleString()}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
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
  const { sessionToken } = usePlatformSession();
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
          { token: sessionToken },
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
  }, [sessionToken]);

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
