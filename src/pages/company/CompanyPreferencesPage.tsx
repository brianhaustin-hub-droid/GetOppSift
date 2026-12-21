import React, { useEffect, useState } from 'react';
import { Building2, Info, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { INTERNATIONAL_TIMEZONES } from '../../data/contributorConstants';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  CompanyNotificationCategory,
  CompanyUserPreferences,
} from '../../types/platformExtended';

interface PreferencesResponse {
  preferences: CompanyUserPreferences;
  organization: {
    id: string;
    name: string;
    timezone: string;
    billingCurrency: string;
    role: string;
  } | null;
  capabilities: {
    canEditOrganizationSettings: boolean;
    canEditPlatformSettings: boolean;
  };
  delivery: {
    inApp: boolean;
    emailConfigured: boolean;
    notice: string;
  };
}

const CATEGORY_OPTIONS: Array<[CompanyNotificationCategory, string]> = [
  ['project', 'Project and task updates'],
  ['quality', 'Submission and review updates'],
  ['talent', 'Talent and invitation updates'],
  ['billing', 'Billing updates'],
  ['system', 'Team and system updates'],
];

export function CompanyPreferencesPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [prefs, setPrefs] = useState<CompanyUserPreferences | null>(null);
  const [org, setOrg] = useState<PreferencesResponse['organization']>(null);
  const [capabilities, setCapabilities] = useState<PreferencesResponse['capabilities']>({
    canEditOrganizationSettings: false,
    canEditPlatformSettings: false,
  });
  const [deliveryNotice, setDeliveryNotice] = useState(
    'Email preferences are stored, but external email delivery is not configured.',
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const res = await platformApiFetch<PreferencesResponse>('/api/v1/companies/preferences', {
        token: sessionToken,
      });
      if (cancelled) return;
      if (!res.ok || !res.data) {
        setError(res.error?.message || 'Unable to load preferences.');
      } else {
        setPrefs(res.data.preferences);
        setOrg(res.data.organization);
        setCapabilities(res.data.capabilities);
        if (res.data.delivery?.notice) setDeliveryNotice(res.data.delivery.notice);
      }
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, reloadKey]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!prefs) return;
    setFormError(null);
    setSaving(true);
    const res = await platformApiFetch<{ preferences: CompanyUserPreferences }>(
      '/api/v1/companies/preferences',
      {
        method: 'PUT',
        token: sessionToken,
        body: {
          inAppNotifications: prefs.inAppNotifications,
          emailNotifications: prefs.emailNotifications,
          notificationCategories: prefs.notificationCategories,
          timezone: prefs.timezone,
          dateFormat: prefs.dateFormat,
        },
      },
    );
    setSaving(false);
    if (res.ok && res.data?.preferences) {
      setPrefs(res.data.preferences);
      pushToast({ tone: 'success', title: 'Preferences saved' });
    } else {
      setFormError(res.error?.message || 'Unable to save preferences.');
      pushToast({ tone: 'error', title: 'Preferences not saved', description: res.error?.message });
    }
  }

  const timezoneOptions = INTERNATIONAL_TIMEZONES.includes(prefs?.timezone || '')
    ? INTERNATIONAL_TIMEZONES
    : prefs?.timezone
      ? [prefs.timezone, ...INTERNATIONAL_TIMEZONES]
      : INTERNATIONAL_TIMEZONES;

  return (
    <CompanyShell
      title="Company Preferences"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Preferences' },
      ]}
      subtitle="Manage your personal notification and workspace display preferences. Organization-wide policies stay restricted to authorized administrators."
    >
      {loading ? (
        <LoadingState label="Loading preferences..." />
      ) : error || !prefs ? (
        <ErrorState
          message={error || 'Preferences unavailable.'}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      ) : (
        <div className="space-y-6 max-w-4xl">
          <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex items-start gap-2.5 text-xs text-[#4C5570]">
            <ShieldCheck className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
            <span>
              These preferences apply only to your own user account in this organization. Another
              member cannot view or change them.
            </span>
          </div>

          <form
            onSubmit={handleSave}
            className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5"
          >
            <h2 className="font-display text-lg font-bold text-[#192448]">
              Personal Preferences
            </h2>
            {formError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.inAppNotifications}
                onChange={(e) => setPrefs({ ...prefs, inAppNotifications: e.target.checked })}
                className="mt-0.5"
              />
              <span className="text-sm text-[#192448]">
                Show in-app notifications in this workspace
              </span>
            </label>

            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-[#192448] mb-1">
                Notification categories
              </legend>
              {CATEGORY_OPTIONS.map(([key, label]) => (
                <label key={key} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.notificationCategories[key] !== false}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        notificationCategories: {
                          ...prefs.notificationCategories,
                          [key]: e.target.checked,
                        },
                      })
                    }
                  />
                  <span className="text-sm text-[#192448]">{label}</span>
                </label>
              ))}
            </fieldset>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.emailNotifications}
                onChange={(e) => setPrefs({ ...prefs, emailNotifications: e.target.checked })}
                className="mt-0.5"
              />
              <span className="text-sm text-[#192448]">
                Email notifications (stored preference; email delivery is not configured)
              </span>
            </label>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{deliveryNotice}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Timezone</span>
                <select
                  aria-label="Timezone"
                  value={prefs.timezone}
                  onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Date and time format</span>
                <select
                  aria-label="Date and time format"
                  value={prefs.dateFormat}
                  onChange={(e) =>
                    setPrefs({ ...prefs, dateFormat: e.target.value as 'locale' | 'iso' })
                  }
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                >
                  <option value="locale">Local date and time</option>
                  <option value="iso">ISO 8601 date and time</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" size="sm" loading={saving}>
                Save Preferences
              </Button>
              <span className="text-[11px] text-[#737B91]">
                Last updated {new Date(prefs.updatedAt).toLocaleString()}
              </span>
            </div>
          </form>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#192448] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#7143EC]" />
                Organization-Wide Settings
              </h2>
              <StatusTag
                label={capabilities.canEditOrganizationSettings ? 'Admin editable' : 'Read only'}
                tone={capabilities.canEditOrganizationSettings ? 'success' : 'neutral'}
              />
            </div>
            {org ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#192448]">
                <div>
                  <dt className="text-[#737B91]">Organization</dt>
                  <dd className="font-semibold">{org.name}</dd>
                </div>
                <div>
                  <dt className="text-[#737B91]">Your organization role</dt>
                  <dd className="font-semibold">{org.role.replace(/_/g, ' ')}</dd>
                </div>
                <div>
                  <dt className="text-[#737B91]">Organization timezone</dt>
                  <dd className="font-semibold">{org.timezone}</dd>
                </div>
                <div>
                  <dt className="text-[#737B91]">Billing currency</dt>
                  <dd className="font-semibold">{org.billingCurrency}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-[#737B91]">Organization details are unavailable.</p>
            )}
            <p className="text-xs text-[#737B91]">
              Organization settings and policies are shared by all members and can only be changed
              by owners and administrators in Organization Settings. Platform security and
              governance settings can only be changed by OppSift administrators.
            </p>
            {capabilities.canEditOrganizationSettings ? (
              <Link
                to="/company/settings"
                className="inline-flex items-center text-xs font-semibold text-[#3B63F5] hover:underline"
              >
                Open organization settings
              </Link>
            ) : (
              <p className="text-xs text-[#737B91]">
                Your role cannot change organization-wide settings.
              </p>
            )}
          </section>
        </div>
      )}
    </CompanyShell>
  );
}
