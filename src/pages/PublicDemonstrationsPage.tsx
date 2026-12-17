import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, FileCode2, Printer, ShieldAlert } from 'lucide-react';
import { Button, LinkButton } from '../components/buttons/Button';
import { LoadingState } from '../components/feedback/FeedbackStates';
import { PageLayout } from '../components/layout/PageLayout';
import { SampleDeliverableItem } from '../types/part5Commercial';

interface PublicDemoPayload {
  banner: string;
  syntheticPilot: {
    id: string;
    bannerLabel: string;
    title: string;
    useCaseCategory: string;
    modality: string;
    targetTaskCount: number;
    completedTaskCount: number;
    qaMode: string;
    reviewerAgreementPct: number | null;
    revisionCount: number;
    deliverableFormat: string;
    closeoutSummary: string;
  } | null;
  deliverables: SampleDeliverableItem[];
}

export function PublicDemonstrationsPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PublicDemoPayload | null>(null);
  const [activeSlug, setActiveSlug] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await fetch('/api/demonstrations');
      const json = (await res.json().catch(() => null)) as PublicDemoPayload | null;
      if (!cancelled && json) {
        setData(json);
        if (json.deliverables?.length > 0) {
          setActiveSlug(json.deliverables[0].slug);
        }
      }
      if (!cancelled) setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeDeliverable =
    data?.deliverables.find((d) => d.slug === activeSlug) || data?.deliverables[0] || null;

  return (
    <PageLayout
      title="Synthetic Sample Deliverables & Pilot Demonstration"
      description="Inspect OppSift's synthetic demonstration pilot walkthrough and 10 watermarked dataset & QA deliverable formats prior to scoping a managed AI training pilot."
    >
      <section className="oppsift-ambient-hero pt-12 pb-10 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-1.5 text-xs font-semibold text-amber-900">
            <ShieldAlert className="w-4 h-4 text-amber-700" />
            OPPSIFT DEMONSTRATION MATERIAL — SYNTHETIC DATA (NOT A REAL CUSTOMER ENGAGEMENT)
          </div>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#192448] text-balance">
                Inspect real deliverable schemas before commissioning a pilot
              </h1>
              <p className="text-sm sm:text-[15px] text-[#737B91] leading-relaxed">
                Explore a complete synthetic financial reasoning evaluation pilot alongside 10
                watermarked deliverable formats—showing exact JSONL structures, rubric axes, and
                dual-reviewer QA documentation.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0 print:hidden">
              <LinkButton to="/request-pilot" variant="primary" size="md">
                Scope a Managed Pilot
                <ArrowRight className="w-4 h-4" />
              </LinkButton>
              <Button variant="secondary" size="md" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                Print Sample Pack
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          {loading ? (
            <LoadingState label="Loading watermarked demonstration materials..." />
          ) : (
            <>
              {data?.syntheticPilot && (
                <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-amber-700">
                        {data.syntheticPilot.bannerLabel}
                      </span>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-[#192448]">
                        {data.syntheticPilot.title}
                      </h2>
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-white border border-[#ECECF5] text-xs font-mono-data font-bold text-[#3B63F5]">
                      {data.syntheticPilot.completedTaskCount} / {data.syntheticPilot.targetTaskCount} Items
                    </span>
                  </div>
                  <p className="text-sm text-[#475577] leading-relaxed">
                    {data.syntheticPilot.closeoutSummary}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div className="rounded-xl bg-white border border-[#ECECF5] p-4 flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#3B63F5]" />
                      <span>
                        Consensus Agreement (Synthetic):{' '}
                        <strong className="text-[#192448]">
                          {data.syntheticPilot.reviewerAgreementPct}%
                        </strong>
                      </span>
                    </div>
                    <div className="rounded-xl bg-white border border-[#ECECF5] p-4 flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#7143EC]" />
                      <span>
                        QA Revision Cycles:{' '}
                        <strong className="text-[#192448]">
                          {data.syntheticPilot.revisionCount} resolved
                        </strong>
                      </span>
                    </div>
                    <div className="rounded-xl bg-white border border-[#ECECF5] p-4 flex items-center gap-2.5">
                      <FileCode2 className="w-4 h-4 text-[#3B63F5]" />
                      <span>
                        Export Spec:{' '}
                        <strong className="text-[#192448]">
                          {data.syntheticPilot.deliverableFormat}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 space-y-2">
                  <h2 className="font-display text-lg font-bold text-[#192448] mb-3">
                    10 Sample Deliverable Formats
                  </h2>
                  {(data?.deliverables || []).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveSlug(item.slug)}
                      className={`w-full text-left rounded-xl border p-4 cursor-pointer space-y-1 transition-colors ${
                        activeDeliverable?.slug === item.slug
                          ? 'bg-[#F0EBFF]/60 border-[#7143EC]'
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

                <div className="lg:col-span-7">
                  {activeDeliverable && (
                    <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4 sticky top-24">
                      <span className="inline-block text-[10px] font-bold px-2.5 py-0.5 rounded bg-amber-100 text-amber-800">
                        {activeDeliverable.watermark}
                      </span>
                      <h3 className="font-display text-xl font-bold text-[#192448]">
                        {activeDeliverable.title}
                      </h3>
                      <p className="text-sm text-[#737B91] leading-relaxed">
                        {activeDeliverable.summary}
                      </p>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {activeDeliverable.schemaFields.map((f) => (
                          <span
                            key={f}
                            className="font-mono-data px-2 py-0.5 rounded bg-[#F8F8FF] border border-[#ECECF5] text-[#475577]"
                          >
                            {f}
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
            </>
          )}
        </div>
      </section>
    </PageLayout>
  );
}
