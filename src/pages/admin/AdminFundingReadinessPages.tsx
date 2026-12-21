import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FolderLock,
  Plus,
  Presentation,
  Printer,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { AdminShell } from '../../components/admin/AdminShell';
import { Button } from '../../components/buttons/Button';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { LogoConceptsExplorer } from '../../components/logos/LogoConceptsExplorer';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  CurrencyCode,
  FinancialScenario,
  GovernanceDocumentItem,
  InvestorEvidenceClaim,
  InvestorPipelineRecord,
  Part5CommercialWorkspace,
  PitchDeckSection,
} from '../../types/part5Commercial';
import { computeFinancialScenario } from '../../utils/commercialMath';

export type FundingReadinessTab =
  | 'overview'
  | 'pitch-deck'
  | 'financial-model'
  | 'unit-economics'
  | 'traction'
  | 'data-room'
  | 'investors'
  | 'milestones';

const FUNDING_TABS: Array<{ key: FundingReadinessTab; label: string; to: string }> = [
  { key: 'overview', label: 'Profile & Evidence', to: '/admin/funding-readiness/overview' },
  { key: 'pitch-deck', label: '20-Section Deck', to: '/admin/funding-readiness/pitch-deck' },
  { key: 'financial-model', label: 'Financial Model', to: '/admin/funding-readiness/financial-model' },
  { key: 'unit-economics', label: 'Unit Economics & Funds', to: '/admin/funding-readiness/unit-economics' },
  { key: 'traction', label: 'Honest Traction', to: '/admin/funding-readiness/traction' },
  { key: 'data-room', label: '13-Folder Data Room', to: '/admin/funding-readiness/data-room' },
  { key: 'investors', label: 'Investor Pipeline', to: '/admin/funding-readiness/investors' },
  { key: 'milestones', label: 'Milestones', to: '/admin/funding-readiness/milestones' },
];

function FundingNavBar({ active }: { active: FundingReadinessTab }) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-[#ECECF5] px-4 py-3 text-xs text-[#475577]">
        <strong className="text-[#192448]">Confidential Orvantis Group LLC Founder Workspace:</strong>{' '}
        Financial assumptions, investor CRM records, and corporate governance folders are restricted
        to authorized admin roles and excluded from all public, contributor, and company pages.
      </div>
      <nav
        aria-label="Funding readiness navigation"
        className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5] print:hidden"
      >
        {FUNDING_TABS.map((t) => (
          <NavLink
            key={t.key}
            to={t.to}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                isActive || active === t.key
                  ? 'oppsift-primary-gradient text-white'
                  : 'text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]'
              }`
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function AdminFundingReadinessPage({
  tab = 'overview',
}: {
  tab?: FundingReadinessTab;
}) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [ws, setWs] = useState<Part5CommercialWorkspace | null>(null);
  const [presentationMode, setPresentationMode] = useState(false);
  const [activeScenarioId, setActiveScenarioId] = useState<'conservative' | 'base' | 'growth'>('base');

  const [newClaim, setNewClaim] = useState({
    claimText: '',
    category: 'Product' as InvestorEvidenceClaim['category'],
    classification: 'Planning Assumption' as InvestorEvidenceClaim['classification'],
    confidence: 'Medium' as InvestorEvidenceClaim['confidence'],
    sourceRef: '',
    approvedForExternal: false,
  });

  const [newInv, setNewInv] = useState({
    fundName: '',
    partnerName: '',
    website: '',
    thesis: '',
    followUpDate: '',
    nextAction: '',
    notes: '',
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

  const activeScenario = useMemo(
    () =>
      ws?.financialScenarios.find((s) => s.id === activeScenarioId) ||
      ws?.financialScenarios[0] ||
      null,
    [ws, activeScenarioId],
  );

  const computedScenario = useMemo(
    () => (activeScenario ? computeFinancialScenario(activeScenario) : null),
    [activeScenario],
  );

  const saveScenario = async (updated: FinancialScenario) => {
    setWs((prev) =>
      prev
        ? {
            ...prev,
            financialScenarios: prev.financialScenarios.map((s) =>
              s.id === updated.id ? updated : s,
            ),
          }
        : prev,
    );
    await platformApiFetch<{ scenario: FinancialScenario }>(
      `/api/v1/admin/part5/financial-scenarios/${updated.id}`,
      { method: 'PUT', token: sessionToken, body: updated },
    );
  };

  const handleSaveClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ claim: InvestorEvidenceClaim }>(
      '/api/v1/admin/part5/evidence-claims',
      { method: 'POST', token: sessionToken, body: newClaim },
    );
    if (res.ok && res.data?.claim) {
      setWs((prev) =>
        prev ? { ...prev, evidenceClaims: [res.data!.claim, ...prev.evidenceClaims] } : prev,
      );
      setNewClaim({
        claimText: '',
        category: 'Product',
        classification: 'Planning Assumption',
        confidence: 'Medium',
        sourceRef: '',
        approvedForExternal: false,
      });
      pushToast({ tone: 'success', title: 'Claim logged in Evidence Registry' });
    }
  };

  const handleSaveDeckSection = async (slide: PitchDeckSection) => {
    const res = await platformApiFetch<{ slide: PitchDeckSection }>(
      `/api/v1/admin/part5/pitch-deck/${slide.id}`,
      { method: 'PATCH', token: sessionToken, body: slide },
    );
    if (res.ok) pushToast({ tone: 'success', title: `Saved ${slide.title}` });
  };

  const handleDocStatus = async (
    doc: GovernanceDocumentItem,
    supplyStatus: GovernanceDocumentItem['supplyStatus'],
  ) => {
    const res = await platformApiFetch<{ document: GovernanceDocumentItem }>(
      `/api/v1/admin/part5/data-room/${doc.id}`,
      { method: 'PATCH', token: sessionToken, body: { supplyStatus } },
    );
    if (res.ok && res.data?.document) {
      setWs((prev) =>
        prev
          ? {
              ...prev,
              governanceDocuments: prev.governanceDocuments.map((d) =>
                d.id === doc.id ? res.data!.document : d,
              ),
            }
          : prev,
      );
    }
  };

  const handleAddInvestor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ investor: InvestorPipelineRecord }>(
      '/api/v1/admin/part5/investors',
      { method: 'POST', token: sessionToken, body: newInv },
    );
    if (res.ok && res.data?.investor) {
      setWs((prev) =>
        prev ? { ...prev, investors: [res.data!.investor, ...prev.investors] } : prev,
      );
      setNewInv({
        fundName: '',
        partnerName: '',
        website: '',
        thesis: '',
        followUpDate: '',
        nextAction: '',
        notes: '',
      });
      pushToast({ tone: 'success', title: 'Investor record saved cleanly' });
    }
  };

  const symbol = activeScenario?.currency === 'EUR' ? '€' : activeScenario?.currency === 'GBP' ? '£' : '$';
  const mult = computedScenario?.displayMultiplierFromUsd || 1;
  const fmtMoney = (usdVal: number) =>
    `${symbol}${(usdVal * mult).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

  return (
    <AdminShell
      title="Investor & Governance Readiness Studio"
      subtitle="Orvantis Group LLC founder diligence workspace: 20-section deck, evidence claim registry, multi-scenario modeling, 13-folder data room, and honest traction ledger."
    >
      <FundingNavBar active={tab} />

      {loading || !ws ? (
        <LoadingState label="Loading Investor & Governance Studio..." />
      ) : (
        <div className="space-y-6">
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  ['Legal Operating Entity', 'OppSift is owned and operated by Orvantis Group LLC.'],
                  ['Commercial Stage', 'Pre-revenue commercial validation & managed pilot readiness MVP. Zero fabricated customer claims.'],
                  ['Delivery Strategy', 'Model A (Turnkey Managed Pilots) generating initial proof & cashflow ahead of Model B self-service scale.'],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1">
                    <div className="text-xs font-semibold text-[#3B63F5]">{k}</div>
                    <p className="text-sm font-medium text-[#192448] leading-relaxed">{v}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleSaveClaim}
                  className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
                >
                  <h2 className="font-display text-base font-bold text-[#192448]">
                    Claim &amp; Evidence Registry
                  </h2>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    placeholder="Exact statement or investor claim..."
                    value={newClaim.claimText}
                    onChange={(e) => setNewClaim((c) => ({ ...c, claimText: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <select
                      value={newClaim.classification}
                      onChange={(e) =>
                        setNewClaim((c) => ({
                          ...c,
                          classification: e.target.value as InvestorEvidenceClaim['classification'],
                        }))
                      }
                      className="px-2.5 py-2 rounded-xl border border-[#ECECF5] bg-white"
                    >
                      <option value="Verified Fact">Verified Fact</option>
                      <option value="Modeled Estimate">Modeled Estimate</option>
                      <option value="Planning Assumption">Planning Assumption</option>
                      <option value="Roadmap Item">Roadmap Item</option>
                      <option value="Unknown / Pending">Unknown / Pending</option>
                    </select>
                    <select
                      value={newClaim.confidence}
                      onChange={(e) =>
                        setNewClaim((c) => ({
                          ...c,
                          confidence: e.target.value as InvestorEvidenceClaim['confidence'],
                        }))
                      }
                      className="px-2.5 py-2 rounded-xl border border-[#ECECF5] bg-white"
                    >
                      <option value="High">High Confidence</option>
                      <option value="Medium">Medium Confidence</option>
                      <option value="Low">Low Confidence</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    placeholder="Source reference"
                    value={newClaim.sourceRef}
                    onChange={(e) => setNewClaim((c) => ({ ...c, sourceRef: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                  <Button type="submit" variant="primary" size="sm" className="w-full">
                    <Plus className="w-3.5 h-3.5" />
                    Register Evidence Claim
                  </Button>
                </form>

                <div className="lg:col-span-7 space-y-2.5">
                  {ws.evidenceClaims.map((claim) => (
                    <div
                      key={claim.id}
                      className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-[#3B63F5]">{claim.classification}</span>
                        <span className="text-[#737B91]">
                          {claim.confidence} Confidence ·{' '}
                          {claim.approvedForExternal ? 'Approved External' : 'Internal Only'}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#192448]">{claim.claimText}</p>
                      <div className="text-[11px] font-mono-data text-[#737B91]">
                        Source: {claim.sourceRef}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-[#ECECF5] p-6">
                <LogoConceptsExplorer />
              </div>
            </div>
          )}

          {tab === 'pitch-deck' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  20-Section Pitch Deck Narrative Builder
                </h2>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setPresentationMode((p) => !p)}
                  >
                    <Presentation className="w-4 h-4" />
                    {presentationMode ? 'Editor Mode' : 'Presentation Preview'}
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => window.print()}>
                    <Printer className="w-4 h-4" />
                    Print / Export PDF
                  </Button>
                </div>
              </div>

              <div className={presentationMode ? 'space-y-4' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
                {ws.pitchDeckSections.map((slide) => (
                  <div
                    key={slide.id}
                    className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#3B63F5]">{slide.title}</span>
                      <span className="px-2 py-0.5 rounded bg-[#F8F8FF] border border-[#ECECF5] text-[10px] font-semibold text-[#7143EC]">
                        {slide.evidenceTag}
                      </span>
                    </div>
                    {presentationMode ? (
                      <>
                        <h3 className="font-display text-lg font-bold text-[#192448]">
                          {slide.headline}
                        </h3>
                        <p className="text-xs text-[#475577] leading-relaxed">{slide.bodyNotes}</p>
                      </>
                    ) : (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={slide.headline}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWs((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    pitchDeckSections: prev.pitchDeckSections.map((s) =>
                                      s.id === slide.id ? { ...s, headline: val } : s,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                          className="w-full px-3 py-1.5 rounded-xl border border-[#ECECF5] text-xs font-bold text-[#192448]"
                        />
                        <textarea
                          rows={2}
                          value={slide.bodyNotes}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWs((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    pitchDeckSections: prev.pitchDeckSections.map((s) =>
                                      s.id === slide.id ? { ...s, bodyNotes: val } : s,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                          className="w-full px-3 py-1.5 rounded-xl border border-[#ECECF5] text-xs text-[#475577]"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleSaveDeckSection(slide)}
                            className="text-[11px] font-semibold text-[#3B63F5] hover:underline cursor-pointer"
                          >
                            Save Section
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'financial-model' && activeScenario && computedScenario && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {ws.financialScenarios.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setActiveScenarioId(sc.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                        activeScenario.id === sc.id
                          ? 'bg-[#192448] text-white border-[#192448]'
                          : 'bg-white text-[#475577] border-[#ECECF5]'
                      }`}
                    >
                      {sc.name}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#737B91]">Display Currency:</span>
                  <select
                    value={activeScenario.currency}
                    onChange={(e) => {
                      const nextCur = e.target.value as CurrencyCode;
                      const defaultFx = nextCur === 'EUR' ? 1.08 : nextCur === 'GBP' ? 1.27 : 1;
                      void saveScenario({
                        ...activeScenario,
                        currency: nextCur,
                        fxToUsdRate: defaultFx,
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-xl border border-[#ECECF5] bg-white font-semibold"
                  >
                    <option value="USD">USD (1.00 FX)</option>
                    <option value="EUR">EUR (1.08 Planning FX)</option>
                    <option value="GBP">GBP (1.27 Planning FX)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-2xl bg-[#F0EBFF]/60 border border-[#7143EC]/25 px-5 py-3 text-xs text-[#192448]">
                <strong>Zero-Baseline Planning Mode:</strong> Scenarios default to zero revenue until
                founder inputs are entered. All figures are planning estimates using explicit FX (1{' '}
                {activeScenario.currency} = {activeScenario.fxToUsdRate} USD).
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-6 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                  <h3 className="font-display text-base font-bold text-[#192448]">
                    8 Revenue Levers &amp; Direct Cost Assumptions
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {(
                      [
                        ['Managed Pilots / Mo', 'revenue', 'managedPilotCountPerMonth'],
                        ['Avg Pilot Price (USD)', 'revenue', 'managedPilotAvgPriceUsd'],
                        ['Per-Task Volume / Mo', 'revenue', 'perTaskVolumePerMonth'],
                        ['Per-Task Price (USD)', 'revenue', 'perTaskAvgPriceUsd'],
                        ['Hourly Expert Hrs / Mo', 'revenue', 'hourlyExpertHoursPerMonth'],
                        ['Hourly Bill Rate (USD)', 'revenue', 'hourlyExpertBillRateUsd'],
                        ['Platform GMV / Mo (USD)', 'revenue', 'platformFeeMonthlyGmvUsd'],
                        ['Workspace Retainers', 'revenue', 'subscriptionRetainerAccounts'],
                        ['Enterprise Managed Accts', 'revenue', 'enterpriseManagedAccounts'],
                        ['Contributor Payout %', 'directCosts', 'contributorPayoutPct'],
                        ['QA Reviewer Cost %', 'directCosts', 'qaReviewerCostPct'],
                        ['KYC Checks / Mo', 'directCosts', 'kycVerificationsPerMonth'],
                      ] as const
                    ).map(([label, sectionKey, fieldKey]) => {
                      const val =
                        sectionKey === 'revenue'
                          ? activeScenario.revenue[fieldKey as keyof FinancialScenario['revenue']]
                          : activeScenario.directCosts[
                              fieldKey as keyof FinancialScenario['directCosts']
                            ];
                      return (
                        <div key={fieldKey}>
                          <label className="block text-[11px] text-[#737B91] mb-1">{label}</label>
                          <input
                            type="number"
                            min={0}
                            value={val}
                            onChange={(e) => {
                              const nextVal = Math.max(0, Number(e.target.value) || 0);
                              const updated: FinancialScenario =
                                sectionKey === 'revenue'
                                  ? {
                                      ...activeScenario,
                                      revenue: { ...activeScenario.revenue, [fieldKey]: nextVal },
                                    }
                                  : {
                                      ...activeScenario,
                                      directCosts: {
                                        ...activeScenario.directCosts,
                                        [fieldKey]: nextVal,
                                      },
                                    };
                              void saveScenario(updated);
                            }}
                            className="w-full px-3 py-1.5 rounded-xl border border-[#ECECF5] font-mono-data text-[#192448]"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <h4 className="font-display text-sm font-bold text-[#192448] pt-2 border-t border-[#ECECF5]">
                    Monthly Operating Expenses &amp; Cash Runway Inputs
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    {(
                      [
                        ['Engineering / Mo ($)', 'monthlyEngineeringUsd'],
                        ['Product & Ops / Mo ($)', 'monthlyProductOpsUsd'],
                        ['Sales & GTM / Mo ($)', 'monthlySalesGtmUsd'],
                        ['Legal & Compliance ($)', 'monthlyLegalComplianceUsd'],
                        ['Starting Cash ($)', 'startingCashUsd'],
                        ['Target Raise ($)', 'targetRaiseUsd'],
                      ] as const
                    ).map(([label, key]) => (
                      <div key={key}>
                        <label className="block text-[11px] text-[#737B91] mb-1">{label}</label>
                        <input
                          type="number"
                          min={0}
                          value={activeScenario.opex[key]}
                          onChange={(e) => {
                            const nextVal = Math.max(0, Number(e.target.value) || 0);
                            void saveScenario({
                              ...activeScenario,
                              opex: { ...activeScenario.opex, [key]: nextVal },
                            });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-xl border border-[#ECECF5] font-mono-data"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    ['Modeled Monthly Revenue', fmtMoney(computedScenario.monthlyRevenueUsd.total)],
                    ['Modeled Annualized Run-Rate', fmtMoney(computedScenario.annualRevenueUsd)],
                    ['Total Direct Delivery Cost (9 Lines)', fmtMoney(computedScenario.monthlyDirectCostsUsd.total)],
                    ['Modeled Gross Profit / Mo', fmtMoney(computedScenario.monthlyGrossProfitUsd)],
                    ['Modeled Gross Margin (%)', `${computedScenario.grossMarginPct.toFixed(1)}%`],
                    ['Total Monthly OpEx', fmtMoney(computedScenario.monthlyTotalOpexUsd)],
                    ['Net Monthly Cash Flow', fmtMoney(computedScenario.netMonthlyCashFlowUsd)],
                    [
                      'Estimated Runway (Starting + Raise)',
                      computedScenario.runwayMonthsWithTargetRaise !== null
                        ? `${computedScenario.runwayMonthsWithTargetRaise} mos`
                        : 'No Net Burn',
                    ],
                  ].map(([label, val]) => (
                    <div
                      key={label}
                      className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1"
                    >
                      <div className="text-xs text-[#737B91]">{label}</div>
                      <div className="font-mono-data text-2xl font-bold text-[#192448]">{val}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'unit-economics' && activeScenario && computedScenario && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Use-of-Funds Capital Allocation (Must Equal 100%)
                </h2>
                {(
                  [
                    ['Engineering & Core Infrastructure (%)', 'engineeringAndInfraPct'],
                    ['Compliance, KYC & Legal Readiness (%)', 'complianceKycAndLegalPct'],
                    ['Enterprise GTM & Pilot Delivery (%)', 'enterpriseGtmAndPilotsPct'],
                    ['Quality Ops & Reviewer Support (%)', 'qualityOpsAndSupportPct'],
                    ['Working Capital Reserve (%)', 'workingCapitalReservePct'],
                  ] as const
                ).map(([label, key]) => (
                  <div key={key} className="flex items-center justify-between gap-4 text-xs">
                    <span className="text-[#475577]">{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={activeScenario.useOfFunds[key]}
                      onChange={(e) => {
                        const nextVal = Math.max(0, Number(e.target.value) || 0);
                        void saveScenario({
                          ...activeScenario,
                          useOfFunds: { ...activeScenario.useOfFunds, [key]: nextVal },
                        });
                      }}
                      className="w-24 px-3 py-1.5 rounded-xl border border-[#ECECF5] font-mono-data text-right"
                    />
                  </div>
                ))}
                <div
                  className={`rounded-xl px-4 py-3 text-xs font-semibold ${
                    computedScenario.useOfFundsValid
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  Allocation Total: {computedScenario.useOfFundsSumPct}%{' '}
                  {computedScenario.useOfFundsValid
                    ? '— Reconciled to 100%'
                    : '— Adjust allocations to sum cleanly to 100%'}
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  ['Break-Even Managed Pilots / Mo', computedScenario.breakEvenPilotsPerMonth !== null ? String(computedScenario.breakEvenPilotsPerMonth) : 'N/A'],
                  ['Modeled Customer Gross LTV', fmtMoney(computedScenario.ltvPerCustomerUsd)],
                  ['Contribution After CAC', fmtMoney(computedScenario.contributionAfterCacUsd)],
                  ['LTV : CAC Ratio', computedScenario.ltvToCacRatio !== null ? `${computedScenario.ltvToCacRatio}x` : 'N/A'],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-2xl bg-white border border-[#ECECF5] p-5">
                    <div className="text-xs text-[#737B91]">{label}</div>
                    <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                      {val}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'traction' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-white border border-[#ECECF5] px-5 py-4 text-xs text-[#475577]">
                <strong className="text-[#192448]">Strict Commercial Honesty Policy:</strong>{' '}
                {ws.traction.auditNote}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  ['Registered Contributors (Real)', ws.traction.registeredContributorsReal],
                  ['Verified Contributors (Real)', ws.traction.verifiedContributorsReal],
                  ['Enterprise Leads (Real)', ws.traction.enterpriseLeadsReal],
                  ['Signed Design Partners', ws.traction.designPartnersSigned],
                  ['Active Paid Pilots', ws.traction.activePaidPilots],
                  ['Completed Paid Projects', ws.traction.completedPaidProjects],
                  ['Recognized Revenue (USD)', ws.traction.recognizedRevenueUsd],
                  ['CRM Active Deals Logged', ws.crmOpportunities.length || null],
                ].map(([metric, val]) => (
                  <div key={String(metric)} className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1">
                    <div className="text-xs text-[#737B91]">{metric}</div>
                    <div className="font-mono-data text-sm font-semibold text-[#192448]">
                      {val === null ? 'Not yet recorded' : String(val)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'data-room' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    Orvantis Group LLC Corporate Governance &amp; 13-Folder Data Room
                  </h2>
                  <p className="text-xs text-[#737B91]">
                    Unfiled corporate formation and IP items remain cleanly marked &ldquo;Not yet
                    supplied&rdquo;.
                  </p>
                </div>
                <span className="font-mono-data text-xs font-semibold text-[#3B63F5]">
                  {ws.governanceDocuments.filter((d) => d.supplyStatus === 'Executed & filed').length}{' '}
                  / {ws.governanceDocuments.length} Filed
                </span>
              </div>

              <div className="rounded-2xl bg-white border border-[#ECECF5] divide-y divide-[#ECECF5]">
                {ws.governanceDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono-data text-[#737B91]">{doc.folderCode}</span>
                        <span className="font-bold text-[#192448]">{doc.title}</span>
                      </div>
                      <div className="text-[11px] text-[#737B91]">
                        {doc.category} · Owner: {doc.owner}
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      {(['Not yet supplied', 'Draft prepared', 'Executed & filed'] as const).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleDocStatus(doc, st)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer border ${
                              doc.supplyStatus === st
                                ? 'bg-[#3B63F5] text-white border-[#3B63F5]'
                                : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
                            }`}
                          >
                            {st}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'investors' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddInvestor}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Manual Investor Pipeline CRM
                </h2>
                <p className="text-[11px] text-[#737B91]">
                  Zero contact scraping or automated emails. Log verified introductions manually.
                </p>
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Fund or Angel Name *"
                  value={newInv.fundName}
                  onChange={(e) => setNewInv((i) => ({ ...i, fundName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="text"
                  placeholder="Partner Name"
                  value={newInv.partnerName}
                  onChange={(e) => setNewInv((i) => ({ ...i, partnerName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="text"
                  placeholder="Investment Thesis"
                  value={newInv.thesis}
                  onChange={(e) => setNewInv((i) => ({ ...i, thesis: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="text"
                  placeholder="Next Action & Target Date"
                  value={newInv.nextAction}
                  onChange={(e) => setNewInv((i) => ({ ...i, nextAction: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <Button type="submit" variant="primary" size="sm" className="w-full">
                  <Plus className="w-3.5 h-3.5" />
                  Save Investor Record
                </Button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {ws.investors.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center space-y-2">
                    <Users className="w-7 h-7 text-[#3B63F5] mx-auto" />
                    <div className="text-sm font-bold text-[#192448]">
                      No investor outreach logged yet
                    </div>
                  </div>
                ) : (
                  ws.investors.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#192448]">{inv.fundName}</span>
                        <span className="text-xs font-mono-data text-[#3B63F5]">{inv.stage}</span>
                      </div>
                      {inv.thesis && <p className="text-xs text-[#475577]">Thesis: {inv.thesis}</p>}
                      {inv.nextAction && (
                        <p className="text-xs text-[#737B91]">Next: {inv.nextAction}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'milestones' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                ['Parts 1–4 Architecture & Trust Layer', 'Public website, official identity, contributor/company portals, Trust Centre, and Product Tour.', 'Completed'],
                ['Part 5 Commercial Validation & Pilot System', '12-stage Managed Pilots, 10 synthetic deliverables, Discovery/CRM, Quotations, Multi-Scenario Finance, Procurement & Demo Studio.', 'Completed (Dev Mode)'],
                ['Production Database, KYC & Payouts Activation', 'Requires explicit post-Part 5 founder approval & environment credentials.', 'Blocked Until Approved'],
                ['First External Paid Pilot (Model A)', 'Requires real customer scoping + MSA/DPA counsel review.', 'Target Milestone'],
              ].map(([t, d, s]) => (
                <div key={t} className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[#192448]">{t}</h3>
                    <span className="text-xs font-semibold text-[#3B63F5]">{s}</span>
                  </div>
                  <p className="text-xs text-[#737B91]">{d}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
