import React, { useEffect, useState } from 'react';
import { CreditCard, Globe, ShieldCheck } from 'lucide-react';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { PayoutRecord, PayoutStatus } from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';

const PAYOUT_STATUSES: Array<{
  status: PayoutStatus;
  label: string;
  tone: StatusTone;
}> = [
  { status: 'not_eligible', label: 'Not eligible', tone: 'neutral' },
  { status: 'pending', label: 'Pending', tone: 'info' },
  { status: 'processing', label: 'Processing', tone: 'lavender' },
  { status: 'paid', label: 'Paid', tone: 'success' },
  { status: 'failed', label: 'Failed', tone: 'danger' },
  { status: 'on_hold', label: 'On hold', tone: 'warning' },
  { status: 'requires_action', label: 'Requires action', tone: 'warning' },
];

export function PaymentsPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [readiness, setReadiness] = useState<{
    configured: boolean;
    supportedCurrencies: string[];
    countryNotice: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [pRes, rRes] = await Promise.all([
          adapter.payments.listPayouts(),
          adapter.payments.getProviderReadiness(),
        ]);
        if (cancelled) return;
        setPayouts(pRes.data || []);
        setReadiness(rRes);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load payout records.');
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

  return (
    <ContributorShell
      title="Payments & Payouts"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Payments' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading payout provider readiness..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4.5 h-4.5 text-[#3B63F5]" />
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    Payout Provider Architecture
                  </h2>
                </div>
                <StatusTag
                  label={readiness?.configured ? 'Active' : 'Pending setup'}
                  tone={readiness?.configured ? 'success' : 'neutral'}
                />
              </div>
              <p className="text-sm text-[#737B91] leading-relaxed">
                {readiness?.countryNotice}
              </p>
              <div className="rounded-xl bg-[#F0EBFF]/50 border border-[#7143EC]/20 p-3.5 flex items-start gap-2 text-xs text-[#192448]">
                <ShieldCheck className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
                <span>
                  OppSift does not collect or store raw bank account numbers, routing codes, or payment credentials inside frontend browser state. Payout onboarding routes through a regulated payout provider once enabled.
                </span>
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Globe className="w-4.5 h-4.5 text-[#7143EC]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  International Currencies & Payout States
                </h2>
              </div>
              <div className="text-xs text-[#4C5570]">
                <span className="font-semibold text-[#192448]">Target Currencies: </span>
                {readiness?.supportedCurrencies.join(' · ') || 'USD · EUR · GBP'}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {PAYOUT_STATUSES.map((s) => (
                  <StatusTag key={s.status} label={s.label} tone={s.tone} />
                ))}
              </div>
            </section>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Payout History
            </h3>
            {payouts.length === 0 ? (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-8 text-center space-y-1">
                <p className="text-sm font-semibold text-[#192448]">
                  No payouts issued yet
                </p>
                <p className="text-xs text-[#737B91]">
                  Settled and processing payout disbursements will be logged here with provider references once payout processing is enabled.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {payouts.map((p) => {
                  const tone =
                    PAYOUT_STATUSES.find((s) => s.status === p.status)?.tone || 'neutral';
                  return (
                    <div
                      key={p.id}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-mono-data text-[#737B91]">
                          {p.reference} · {p.methodSummary}
                        </div>
                        <div className="text-sm font-bold text-[#192448]">
                          {p.currency} {p.amount.toFixed(2)}
                        </div>
                        <div className="text-xs text-[#737B91]">
                          Initiated {formatInternationalDate(p.initiatedAt)}
                        </div>
                      </div>
                      <StatusTag label={p.status.replace(/_/g, ' ')} tone={tone} />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
