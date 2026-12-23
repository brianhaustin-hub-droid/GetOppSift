import React, { useEffect, useState } from 'react';
import { Bell, Eye, Info, Lock, Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import {
  INTERNATIONAL_COUNTRIES,
  INTERNATIONAL_TIMEZONES,
  countryFlag,
} from '../../data/contributorConstants';
import { useAuth } from '../../hooks/useAuth';
import { useContributorSession } from '../../hooks/useContributorSession';
import { ContributorPreference } from '../../types/contributorPlatform';

export type SettingsTabKey = 'account' | 'security' | 'privacy' | 'notifications';

export function SettingsPage({ initialTab = 'account' }: { initialTab?: SettingsTabKey }) {
  const { adapter, isPreviewActive } = useContributorSession();
  const { supabaseConfigured } = useAuth();
  const [tab, setTab] = useState<SettingsTabKey>(initialTab);
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState<ContributorPreference | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await adapter.preferences.getPreferences();
      if (cancelled) return;
      if (res.data) setPrefs(res.data);
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  async function savePrefs(next: ContributorPreference, message: string) {
    setNotice(null);
    const res = await adapter.preferences.updatePreferences(next);
    if (!res.ok) {
      setNotice(
        res.error?.message ||
          'Persisting settings requires a connected storage backend.',
      );
      return;
    }
    if (res.data) setPrefs(res.data);
    setNotice(message);
  }

  return (
    <ContributorShell
      title="Account Settings"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Settings' },
      ]}
    >
      {loading || !prefs ? (
        <LoadingState label="Loading preferences..." />
      ) : (
        <div className="max-w-4xl space-y-6">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['account', 'Account & Localization', '/contributor/settings', Settings],
                ['security', 'Security & Sessions', '/contributor/settings/security', Lock],
                ['privacy', 'Privacy & Data Rights', '/contributor/settings/privacy', Eye],
                ['notifications', 'Notifications', '/contributor/settings/notifications', Bell],
              ] as const
            ).map(([key, label, href, Icon]) => (
              <Link
                key={key}
                to={href}
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  tab === key
                    ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                    : 'bg-white text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </Link>
            ))}
          </div>

          {notice && (
            <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/25 px-4 py-3 text-xs text-[#192448]">
              {notice}
            </div>
          )}

          {tab === 'account' && (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Language, Country & Timezone
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Country</span>
                  <select
                    value={prefs.countryCode}
                    onChange={(e) => setPrefs({ ...prefs, countryCode: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  >
                    <option value="">Select country...</option>
                    {INTERNATIONAL_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {countryFlag(c.code)} {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Timezone</span>
                  <select
                    value={prefs.timezone}
                    onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  >
                    {INTERNATIONAL_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => savePrefs(prefs, 'Localization preferences saved.')}
              >
                Save Account Preferences
              </Button>
            </section>
          )}

          {tab === 'security' && (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Authentication & Session Controls
                </h2>
                <StatusTag
                  label={
                    isPreviewActive
                      ? 'Preview session'
                      : supabaseConfigured
                        ? 'Active account session'
                        : 'Session verification required'
                  }
                  tone={isPreviewActive ? 'lavender' : supabaseConfigured ? 'success' : 'neutral'}
                />
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex items-start gap-2.5 text-xs text-[#4C5570]">
                <Info className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                <span>
                  Password resets, email changes, and multi-factor enrollment require an active identity backend. Passwords and tokens are never stored in browser storage.
                </span>
              </div>
            </section>
          )}

          {tab === 'privacy' && (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                International Privacy & Data Controls
              </h2>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.privacy.profileMatchingConsent}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      privacy: {
                        ...prefs.privacy,
                        profileMatchingConsent: e.target.checked,
                      },
                    })
                  }
                  className="mt-1"
                />
                <span className="text-sm text-[#192448]">
                  Allow OppSift to match my self-declared skills and verified qualifications with eligible AI training projects.
                </span>
              </label>

              <div className="flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => savePrefs(prefs, 'Privacy consent updated.')}
                >
                  Save Privacy Preferences
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    savePrefs(
                      {
                        ...prefs,
                        privacy: {
                          ...prefs.privacy,
                          dataExportRequestedAt: new Date().toISOString(),
                        },
                      },
                      'Data export request logged in preview session.',
                    )
                  }
                >
                  Request Data Export
                </Button>
              </div>

              <div className="pt-4 border-t border-[#ECECF5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-[#192448]">
                    Identity &amp; Privacy
                  </div>
                  <p className="text-xs text-[#737B91]">
                    Manage identity data, privacy choices, access history, and deletion requests.
                  </p>
                </div>
                <Link
                  to="/contributor/privacy/identity"
                  className="inline-flex items-center justify-center rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-4 py-2 text-xs font-semibold text-[#3B63F5] hover:border-[#3B63F5]/40 transition-colors shrink-0"
                >
                  Open Identity &amp; Privacy
                </Link>
              </div>
            </section>
          )}

          {tab === 'notifications' && (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Notification Preferences
              </h2>
              <div className="space-y-3">
                {(
                  [
                    ['emailUpdates', 'Email summaries and deadline reminders'],
                    ['platformAlerts', 'In-app contributor alerts'],
                    ['assessmentUpdates', 'Assessment results and qualification updates'],
                    ['projectUpdates', 'New project invitations and training steps'],
                    ['paymentUpdates', 'Approved ledger entries and payout updates'],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.notifications[field]}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          notifications: {
                            ...prefs.notifications,
                            [field]: e.target.checked,
                          },
                        })
                      }
                    />
                    <span className="text-sm text-[#192448]">{label}</span>
                  </label>
                ))}
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => savePrefs(prefs, 'Notification preferences updated.')}
              >
                Save Notification Preferences
              </Button>
            </section>
          )}
        </div>
      )}
    </ContributorShell>
  );
}
