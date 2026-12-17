import React, { useEffect, useMemo, useState } from 'react';
import { Download, Info, Wallet } from 'lucide-react';
import { Button } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { SUPPORTED_PAYOUT_CURRENCIES } from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  EarningEntry,
  EarningStatus,
  EarningsSummary,
} from '../../types/contributorPlatform';
import { formatCompensationModel, formatInternationalDate } from '../../utils/formatters';

function toneForEarning(status: EarningStatus): StatusTone {
  switch (status) {
    case 'paid':
    case 'approved':
      return 'success';
    case 'payable':
      return 'info';
    case 'under_review':
    case 'submitted':
      return 'lavender';
    case 'adjustment':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function EarningsPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<EarningsSummary | null>(null);
  const [ledger, setLedger] = useState<EarningEntry[]>([]);
  const [currencyFilter, setCurrencyFilter] = useState('ALL');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [sumRes, ledRes] = await Promise.all([
          adapter.earnings.getSummary(),
          adapter.earnings.listLedger(),
        ]);
        if (cancelled) return;
        setSummary(sumRes.data || null);
        setLedger(ledRes.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load earnings ledger.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  const filteredLedger = useMemo(() => {
    if (currencyFilter === 'ALL') return ledger;
    return ledger.filter((e) => e.currency === currencyFilter);
  }, [ledger, currencyFilter]);

  function handleExportCsv() {
    const headers = [
      'Entry ID',
      'Project',
      'Source Type',
      'Source Reference',
      'Compensation Type',
      'Amount',
      'Currency',
      'Status',
      'Recorded At',
      'Payment Reference',
    ];
    const rows = filteredLedger.map((e) => [
      e.id,
      e.projectTitle,
      e.sourceType,
      e.sourceReferenceId,
      e.compensationType,
      e.amount.toFixed(2),
      e.currency,
      e.status,
      e.recordedAt,
      e.paymentReference || '',
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'oppsift-earnings-statement.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  const displayCurrency = summary?.currency || 'USD';
  const cards = [
    { label: 'Estimated', value: summary?.estimated ?? 0 },
    { label: 'Submitted', value: summary?.submitted ?? 0 },
    { label: 'Under Review', value: summary?.underReview ?? 0 },
    { label: 'Approved', value: summary?.approved ?? 0 },
    { label: 'Payable', value: summary?.payable ?? 0 },
    { label: 'Paid', value: summary?.paid ?? 0 },
    { label: 'Adjustments', value: summary?.adjustments ?? 0 },
  ];

  return (
    <ContributorShell
      title="Earnings Ledger"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Earnings' },
      ]}
      actions={
        <Button variant="secondary" size="sm" onClick={handleExportCsv}>
          <Download className="w-4 h-4" />
          Export Statement (CSV)
        </Button>
      }
    >
      {loading ? (
        <LoadingState label="Loading compensation ledger..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex items-start gap-2.5 text-xs text-[#4C5570]">
            <Info className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
            <span>
              Balances strictly separate estimated, submitted, under review, approved, payable, paid, and adjustment entries. Official ledger records are generated server-side upon deliverable or session approval.
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {cards.map((c) => (
              <div
                key={c.label}
                className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1"
              >
                <div className="text-xs font-medium text-[#737B91]">{c.label}</div>
                <div className="font-mono-data text-lg font-extrabold text-[#192448]">
                  {displayCurrency} {c.value.toFixed(2)}
                </div>
              </div>
            ))}
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-4.5 h-4.5 text-[#7143EC]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Ledger Entries
                </h2>
              </div>
              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value)}
                aria-label="Filter by currency"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs text-[#192448]"
              >
                <option value="ALL">All Currencies</option>
                {SUPPORTED_PAYOUT_CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-8 text-center space-y-1">
                <p className="text-sm font-semibold text-[#192448]">
                  No earnings recorded yet.
                </p>
                <p className="text-xs text-[#737B91]">
                  Approved task submissions and approved hourly sessions will populate itemized ledger rows here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#ECECF5] text-[#737B91]">
                      <th className="py-2.5 pr-4">Project</th>
                      <th className="py-2.5 pr-4">Type</th>
                      <th className="py-2.5 pr-4">Reference</th>
                      <th className="py-2.5 pr-4">Amount</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Recorded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLedger.map((entry) => (
                      <tr key={entry.id} className="border-b border-[#ECECF5]/60">
                        <td className="py-3 pr-4 font-semibold text-[#192448]">
                          {entry.projectTitle}
                        </td>
                        <td className="py-3 pr-4 text-[#737B91]">
                          {formatCompensationModel(entry.compensationType)}
                        </td>
                        <td className="py-3 pr-4 font-mono-data text-[#737B91]">
                          {entry.sourceReferenceId}
                        </td>
                        <td className="py-3 pr-4 font-mono-data font-bold text-[#192448]">
                          {entry.currency} {entry.amount.toFixed(2)}
                        </td>
                        <td className="py-3 pr-4">
                          <StatusTag
                            label={entry.status.replace(/_/g, ' ')}
                            tone={toneForEarning(entry.status)}
                          />
                        </td>
                        <td className="py-3 text-[#737B91]">
                          {formatInternationalDate(entry.recordedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
