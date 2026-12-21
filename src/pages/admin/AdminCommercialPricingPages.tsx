import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  Plus,
  Printer,
} from 'lucide-react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { AdminShell } from '../../components/admin/AdminShell';
import { Button } from '../../components/buttons/Button';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import { CommercialQuotation, Part5CommercialWorkspace } from '../../types/part5Commercial';
import { computeCommercialQuotation } from '../../utils/commercialMath';

export function AdminCommercialPages({
  tab = 'overview',
}: {
  tab?: 'overview' | 'services' | 'quotations' | 'quotation_detail';
}) {
  const { quotationId = '' } = useParams();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [ws, setWs] = useState<Part5CommercialWorkspace | null>(null);

  const [form, setForm] = useState({
    clientOrganization: '',
    useCaseTitle: '',
    currency: 'USD' as 'USD' | 'EUR' | 'GBP',
    pricingModel: 'per_task' as 'per_task' | 'hourly' | 'fixed_pilot',
    taskVolume: 250,
    estimatedMinutesPerTask: 30,
    billableRatePerUnit: 45,
    setupFee: 1500,
    contributorRatePerHour: 32,
    qaOverheadPct: 20,
    kycUnitsCount: 10,
    kycUnitCost: 2.5,
    paymentFeePct: 2.9,
    infraAndToolingFlat: 350,
    targetGrossMarginFloorPct: 35,
    timelineWeeks: 4,
    deliverableFormat: 'JSONL + QA Summary',
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
        '/api/v1/admin/part5/workspace',
        { token: sessionToken },
      );
      if (!cancelled && res.ok && res.data?.workspace) {
        setWs(res.data.workspace);
      }
      if (!cancelled) setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const livePreviewCalc = useMemo(
    () =>
      computeCommercialQuotation({
        ...form,
        id: 'preview',
        quotationCode: 'PREVIEW',
        status: 'draft_quotation',
        disclaimer: 'DRAFT QUOTATION / PROPOSAL PREVIEW — NOT A SIGNED CONTRACT OR TAX INVOICE',
        legalChecklist: {
          msaReviewed: false,
          dpaReviewed: false,
          ipClauseConfirmed: false,
          paymentTermsConfirmed: false,
        },
        createdAt: '',
        updatedAt: '',
      }),
    [form],
  );

  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ quotation: CommercialQuotation }>(
      '/api/v1/admin/part5/commercial/quotations',
      { method: 'POST', token: sessionToken, body: form },
    );
    if (res.ok && res.data?.quotation) {
      setWs((prev) =>
        prev ? { ...prev, quotations: [res.data!.quotation, ...prev.quotations] } : prev,
      );
      setForm((f) => ({ ...f, clientOrganization: '', useCaseTitle: '' }));
      pushToast({ tone: 'success', title: 'Draft quotation created (non-binding)' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to create draft quotation', description: res.error?.message });
    }
  };

  const toggleLegalCheck = async (
    quote: CommercialQuotation,
    key: keyof CommercialQuotation['legalChecklist'],
  ) => {
    const nextChecklist = {
      ...quote.legalChecklist,
      [key]: !quote.legalChecklist[key],
    };
    const res = await platformApiFetch<{ quotation: CommercialQuotation }>(
      `/api/v1/admin/part5/commercial/quotations/${quote.id}`,
      {
        method: 'PATCH',
        token: sessionToken,
        body: { legalChecklist: nextChecklist },
      },
    );
    if (res.ok && res.data?.quotation) {
      setWs((prev) =>
        prev
          ? {
              ...prev,
              quotations: prev.quotations.map((q) =>
                q.id === quote.id ? res.data!.quotation : q,
              ),
            }
          : prev,
      );
    }
  };

  const activeQuote =
    ws?.quotations.find((q) => q.id === quotationId) || ws?.quotations[0] || null;
  const activeQuoteCalc = activeQuote ? computeCommercialQuotation(activeQuote) : null;

  return (
    <AdminShell
      title="Commercial Pricing & Quotation Engine"
      subtitle="Model pilot pricing, contributor/QA direct costs, and target gross margin floors. Outputs strictly draft quotations & proposal previews—never binding contracts or tax invoices."
    >
      <nav className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5] print:hidden">
        {[
          { key: 'overview', label: 'Pricing Workspace', to: '/admin/commercial' },
          { key: 'services', label: 'Service Matrix', to: '/admin/commercial/services' },
          { key: 'quotations', label: 'Quotation Builder', to: '/admin/commercial/quotations' },
          ...(activeQuote
            ? [
                {
                  key: 'quotation_detail',
                  label: 'Proposal Preview',
                  to: `/admin/commercial/quotation/${activeQuote.id}`,
                },
              ]
            : []),
        ].map((n) => (
          <NavLink
            key={n.key}
            to={n.to}
            end={n.key === 'overview'}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-xl text-xs font-medium ${
                isActive || tab === n.key
                  ? 'oppsift-primary-gradient text-white'
                  : 'text-[#737B91] hover:text-[#192448]'
              }`
            }
          >
            {n.label}
          </NavLink>
        ))}
      </nav>

      {loading || !ws ? (
        <LoadingState label="Loading commercial pricing engine..." />
      ) : (
        <div className="space-y-6">
          {(tab === 'overview' || tab === 'services') && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ws.commercialServices.map((svc) => (
                <div
                  key={svc.id}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2"
                >
                  <div className="text-[11px] font-semibold text-[#3B63F5]">{svc.category}</div>
                  <h2 className="font-display text-base font-bold text-[#192448]">{svc.name}</h2>
                  <p className="text-xs font-medium text-[#7143EC]">{svc.indicativeRangeLabel}</p>
                  <p className="text-xs text-[#737B91]">QA: {svc.includedQa}</p>
                </div>
              ))}
            </div>
          )}

          {(tab === 'overview' || tab === 'quotations') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateQuotation}
                className="lg:col-span-6 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    Pilot Scoping &amp; Margin Quotation Builder
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                    Draft Only
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Prospective client name"
                    value={form.clientOrganization}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, clientOrganization: e.target.value }))
                    }
                    className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="Pilot use case title"
                    value={form.useCaseTitle}
                    onChange={(e) => setForm((f) => ({ ...f, useCaseTitle: e.target.value }))}
                    className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] text-[#737B91] mb-1">Pricing Model</label>
                    <select
                      value={form.pricingModel}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          pricingModel: e.target.value as 'per_task' | 'hourly' | 'fixed_pilot',
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#ECECF5] bg-white"
                    >
                      <option value="per_task">Per Task</option>
                      <option value="hourly">Hourly</option>
                      <option value="fixed_pilot">Fixed Pilot</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#737B91] mb-1">Task Volume</label>
                    <input
                      type="number"
                      min={1}
                      value={form.taskVolume}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, taskVolume: Math.max(1, Number(e.target.value) || 1) }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#ECECF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#737B91] mb-1">Mins / Task</label>
                    <input
                      type="number"
                      min={1}
                      value={form.estimatedMinutesPerTask}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          estimatedMinutesPerTask: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#ECECF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#737B91] mb-1">
                      Billable Rate / Unit
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.billableRatePerUnit}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          billableRatePerUnit: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#ECECF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#737B91] mb-1">
                      Contributor $/hr
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.contributorRatePerHour}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          contributorRatePerHour: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#ECECF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#737B91] mb-1">QA Overhead %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={form.qaOverheadPct}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          qaOverheadPct: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#ECECF5]"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-[#737B91]">Quoted Price</div>
                    <div className="font-mono-data text-sm font-bold text-[#192448]">
                      ${livePreviewCalc.totalQuotedPrice.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#737B91]">Direct Cost</div>
                    <div className="font-mono-data text-sm font-bold text-[#192448]">
                      ${livePreviewCalc.totalEstimatedDirectCost.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#737B91]">Gross Profit</div>
                    <div className="font-mono-data text-sm font-bold text-[#3B63F5]">
                      ${livePreviewCalc.estimatedGrossProfit.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#737B91]">Gross Margin</div>
                    <div
                      className={`font-mono-data text-sm font-bold ${
                        livePreviewCalc.meetsTargetMarginFloor ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {livePreviewCalc.estimatedGrossMarginPct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <Button type="submit" variant="primary" size="sm" className="w-full">
                  <Plus className="w-3.5 h-3.5" />
                  Save Draft Quotation
                </Button>
              </form>

              <div className="lg:col-span-6 space-y-3">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  Saved Draft Quotations ({ws.quotations.length})
                </h3>
                {ws.quotations.map((q) => {
                  const calc = computeCommercialQuotation(q);
                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-data text-xs font-bold text-[#3B63F5]">
                          {q.quotationCode}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                          Non-Binding Draft
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[#192448]">
                        {q.clientOrganization} — {q.useCaseTitle}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475577]">
                        <span>
                          Quote: {q.currency} {calc.totalQuotedPrice.toLocaleString('en-US', { maximumFractionDigits: 0 })} · Margin: {calc.estimatedGrossMarginPct.toFixed(1)}%
                        </span>
                        <Link
                          to={`/admin/commercial/quotation/${q.id}`}
                          className="font-semibold text-[#3B63F5] hover:underline"
                        >
                          Open Printable Preview →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'quotation_detail' && activeQuote && activeQuoteCalc && (
            <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-bold text-amber-900 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  {activeQuote.disclaimer}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => window.print()}
                  className="print:hidden"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Proposal Preview
                </Button>
              </div>

              <div className="flex flex-wrap justify-between gap-4 border-b border-[#ECECF5] pb-4">
                <div>
                  <div className="text-xs font-mono-data text-[#3B63F5]">
                    {activeQuote.quotationCode} · Orvantis Group LLC
                  </div>
                  <h2 className="font-display text-2xl font-bold text-[#192448]">
                    {activeQuote.clientOrganization}
                  </h2>
                  <p className="text-sm text-[#737B91]">{activeQuote.useCaseTitle}</p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#737B91]">Draft Total Quoted</div>
                  <div className="font-mono-data text-2xl font-bold text-[#192448]">
                    {activeQuote.currency}{' '}
                    {activeQuoteCalc.totalQuotedPrice.toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                    })}
                  </div>
                  <div className="text-xs text-[#3B63F5]">
                    Est. Gross Margin: {activeQuoteCalc.estimatedGrossMarginPct.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-2 rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5">
                  <div className="font-bold text-[#192448]">Cost &amp; Margin Breakdown</div>
                  <div className="flex justify-between">
                    <span>Estimated Delivery Hours</span>
                    <span className="font-mono-data">{activeQuoteCalc.totalEstimatedHours.toFixed(1)} hrs</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Contributor Payouts</span>
                    <span className="font-mono-data">${activeQuoteCalc.contributorDirectCost.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Independent QA Overhead</span>
                    <span className="font-mono-data">${activeQuoteCalc.qaOverheadCost.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>KYC + Payment + Tooling</span>
                    <span className="font-mono-data">
                      ${(
                        activeQuoteCalc.kycCost +
                        activeQuoteCalc.paymentProcessingCost +
                        activeQuoteCalc.infraAndToolingFlat
                      ).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5">
                  <div className="font-bold text-[#192448]">
                    Pre-Execution Legal Review Checklist
                  </div>
                  {(
                    [
                      ['msaReviewed', 'Master Services Agreement (MSA) counsel reviewed'],
                      ['dpaReviewed', 'Data Processing Addendum (DPA) verified'],
                      ['ipClauseConfirmed', 'Deliverable IP assignment terms confirmed'],
                      ['paymentTermsConfirmed', 'Orvantis Group LLC billing terms confirmed'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeQuote.legalChecklist[key]}
                        onChange={() => toggleLegalCheck(activeQuote, key)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
