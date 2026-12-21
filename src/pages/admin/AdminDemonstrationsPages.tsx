import React, { useEffect, useState } from 'react';
import { Copy, FileCode2, Layers, Printer, RotateCcw, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AdminShell } from '../../components/admin/AdminShell';
import { Button } from '../../components/buttons/Button';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  MANAGED_PILOT_STAGES,
  Part5CommercialWorkspace,
  SampleDeliverableItem,
} from '../../types/part5Commercial';

export function AdminDemonstrationsPage({
  section = 'hub',
}: {
  section?: 'hub' | 'projects' | 'deliverables';
}) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [workspace, setWorkspace] = useState<Part5CommercialWorkspace | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeDeliverable, setActiveDeliverable] = useState<SampleDeliverableItem | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
      '/api/v1/admin/part5/workspace',
      { token: sessionToken },
    );
    if (res.ok && res.data?.workspace) {
      setWorkspace(res.data.workspace);
      if (!activeDeliverable && res.data.workspace.sampleDeliverables.length > 0) {
        setActiveDeliverable(res.data.workspace.sampleDeliverables[0]);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);

  const handleResetDemo = async () => {
    const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
      '/api/v1/admin/part5/reset-demo',
      { method: 'POST', token: sessionToken },
    );
    if (res.ok && res.data?.workspace) {
      setWorkspace(res.data.workspace);
      setActiveDeliverable(res.data.workspace.sampleDeliverables[0] || null);
      pushToast({ tone: 'success', title: 'Synthetic demonstration pack reset cleanly' });
    }
  };

  const deliverables = workspace?.sampleDeliverables || [];
  const categories = ['All', ...Array.from(new Set(deliverables.map((d) => d.category)))];
  const filteredDeliverables =
    selectedCategory === 'All'
      ? deliverables
      : deliverables.filter((d) => d.category === selectedCategory);
  const syntheticPilot = workspace?.managedPilots.find((p) => p.isSyntheticDemo) || null;

  const copyPayload = async (payload: string) => {
    try {
      await navigator.clipboard.writeText(payload);
      pushToast({ tone: 'success', title: 'Synthetic payload copied' });
    } catch {
      pushToast({ tone: 'error', title: 'Clipboard unavailable in browser context' });
    }
  };

  return (
    <AdminShell
      title={
        section === 'deliverables'
          ? 'Sample Deliverables Library (10 Synthetic Packs)'
          : section === 'projects'
            ? 'Synthetic Demonstration Pilot Walkthrough'
            : 'OppSift Commercial Demonstration Centre'
      }
      subtitle="Clearly watermarked demonstration artifacts illustrating dataset structure, QA consensus metrics, and delivery packaging without fabricating customer logos or live revenue."
      actions={
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link
            to="/demonstrations"
            className="px-3.5 py-2 rounded-xl border border-[#ECECF5] bg-white text-xs font-semibold text-[#192448] hover:bg-[#F8F8FF]"
          >
            View Public /demonstrations Page
          </Link>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" />
            Print / Export
          </Button>
          <Button variant="secondary" size="sm" onClick={handleResetDemo}>
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo
          </Button>
        </div>
      }
    >
      {loading ? (
        <LoadingState label="Loading synthetic demonstration materials..." />
      ) : (
        <div className="space-y-6">
          {/* Mandatory Watermark Banner */}
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3.5 flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950">
              <strong className="font-bold block">
                OPPSIFT DEMONSTRATION MATERIAL — SYNTHETIC DATA
              </strong>
              Every scenario, metric, and sample payload in this centre is synthetic demonstration
              material designed for enterprise scoping calls and investor walkthroughs.
            </div>
          </div>

          {section === 'hub' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
                <Layers className="w-5 h-5 text-[#3B63F5]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Synthetic Pilot Case Walkthrough
                </h2>
                <p className="text-xs text-[#737B91] leading-relaxed">
                  {syntheticPilot?.title || 'Human Evaluation of AI-Generated Financial Responses'} —
                  12 lifecycle stages, 250 synthetic items, 92.4% inter-reviewer agreement, and 6
                  revision cycles.
                </p>
                <Link
                  to="/admin/demonstrations/projects"
                  className="inline-block text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  Open Pilot Walkthrough →
                </Link>
              </div>
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
                <FileCode2 className="w-5 h-5 text-[#7143EC]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  10 Formatted Sample Deliverables
                </h2>
                <p className="text-xs text-[#737B91] leading-relaxed">
                  Inspect SFT JSONL, RLHF preference comparisons, rubric scorecards, coding logs,
                  multilingual CSVs, and pilot closeout manifests.
                </p>
                <Link
                  to="/admin/demonstrations/deliverables"
                  className="inline-block text-xs font-semibold text-[#7143EC] hover:underline"
                >
                  Browse All 10 Deliverables →
                </Link>
              </div>
            </div>
          )}

          {(section === 'hub' || section === 'projects') && syntheticPilot && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-amber-700">
                    {syntheticPilot.bannerLabel}
                  </span>
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    {syntheticPilot.title}
                  </h2>
                </div>
                <span className="text-xs font-mono-data font-bold text-[#3B63F5]">
                  {syntheticPilot.completedTaskCount}/{syntheticPilot.targetTaskCount} Items ·{' '}
                  {syntheticPilot.reviewerAgreementPct}% IAA
                </span>
              </div>
              <p className="text-xs text-[#475577] leading-relaxed">
                {syntheticPilot.closeoutSummary}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-[11px]">
                {MANAGED_PILOT_STAGES.map((st, idx) => (
                  <div
                    key={st.key}
                    className={`rounded-xl border p-2.5 ${
                      idx <= syntheticPilot.stageIndex
                        ? 'bg-[#F0EBFF]/60 border-[#7143EC]/30 text-[#192448] font-semibold'
                        : 'bg-[#F8F8FF] border-[#ECECF5] text-[#737B91]'
                    }`}
                  >
                    {st.label}
                  </div>
                ))}
              </div>
            </div>
          )}

          {(section === 'hub' || section === 'deliverables') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                        selectedCategory === cat
                          ? 'bg-[#3B63F5] text-white border-[#3B63F5]'
                          : 'bg-white text-[#737B91] border-[#ECECF5]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {filteredDeliverables.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveDeliverable(item)}
                      className={`w-full text-left rounded-xl border p-4 cursor-pointer space-y-1 transition-colors ${
                        activeDeliverable?.id === item.id
                          ? 'bg-[#F0EBFF]/70 border-[#7143EC]'
                          : 'bg-white border-[#ECECF5] hover:bg-[#F8F8FF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#192448]">{item.title}</span>
                        <span className="text-[10px] font-mono-data px-2 py-0.5 rounded bg-[#F8F8FF] border border-[#ECECF5] text-[#3B63F5]">
                          {item.format}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#737B91]">{item.subtitle}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7">
                {activeDeliverable && (
                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 mb-1">
                          {activeDeliverable.watermark}
                        </span>
                        <h3 className="font-display text-lg font-bold text-[#192448]">
                          {activeDeliverable.title}
                        </h3>
                        <p className="text-xs text-[#737B91] mt-1">{activeDeliverable.summary}</p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => copyPayload(activeDeliverable.samplePayload)}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Sample
                      </Button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {activeDeliverable.schemaFields.map((field) => (
                        <span
                          key={field}
                          className="font-mono-data px-2 py-0.5 rounded bg-[#F8F8FF] border border-[#ECECF5] text-[#475577]"
                        >
                          {field}
                        </span>
                      ))}
                    </div>

                    <pre className="rounded-xl bg-[#192448] text-slate-100 p-4 text-xs font-mono-data overflow-x-auto leading-relaxed">
                      {activeDeliverable.samplePayload}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
