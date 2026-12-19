import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Info } from 'lucide-react';
import { Button } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import { CompanyOrganization } from '../../types/platformExtended';

const ONBOARDING_STEPS = [
  'Organization Profile',
  'Business & Industry',
  'Location & Operating Timezone',
  'Authorized Representative',
  'AI Training & Evaluation Goals',
  'Preferred Contributor Domains',
  'Team Invitations',
  'Billing Setup & Currency',
  'Security & Confidentiality Terms',
  'Submit for Verification Review',
];

export function CompanyOnboardingPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(1);
  const [org, setOrg] = useState<CompanyOrganization | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'project_manager' | 'reviewer' | 'billing_manager'>('project_manager');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ organization: CompanyOrganization }>(
        '/api/v1/companies/organization',
        { token: sessionToken },
      );
      if (cancelled) return;
      if (res.ok && res.data) {
        setOrg(res.data.organization);
        setStep(res.data.organization.onboardingStep || 1);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  async function saveOnboarding(nextStep: number, markComplete = false) {
    if (!org) return;
    setSaving(true);
    const res = await platformApiFetch<{ organization: CompanyOrganization }>(
      '/api/v1/companies/onboarding',
      {
        method: 'PUT',
        token: sessionToken,
        body: {
          name: org.name,
          legalEntityName: org.legalEntityName,
          industry: org.industry,
          website: org.website,
          country: org.country,
          timezone: org.timezone,
          billingCurrency: org.billingCurrency,
          billingContactEmail: org.billingContactEmail,
          primaryRepresentative: org.primaryRepresentative,
          onboardingStep: nextStep,
          onboardingCompleted: markComplete ? true : org.onboardingCompleted,
          projectGoals: org.projectGoals,
          domainFocus: org.domainFocus,
          preferredWorkforceSize: org.preferredWorkforceSize,
          securityNotes: org.securityNotes,
          confidentialityAccepted: org.confidentialityAccepted,
        },
      },
    );
    setSaving(false);
    if (res.ok && res.data) {
      setOrg(res.data.organization);
      pushToast({
        tone: 'success',
        title: markComplete ? 'Submitted for organization verification' : `Step ${step} saved`,
      });
    } else {
      pushToast({ tone: 'error', title: 'Save failed', description: res.error?.message });
    }
  }

  async function handleInviteTeamMember() {
    if (!inviteEmail.trim()) return;
    const res = await platformApiFetch('/api/v1/companies/team/invitations', {
      method: 'POST',
      token: sessionToken,
      body: { email: inviteEmail.trim(), role: inviteRole },
    });
    if (res.ok) {
      pushToast({ tone: 'success', title: 'Team invitation queued' });
      setInviteEmail('');
    } else {
      pushToast({ tone: 'error', title: 'Invite failed', description: res.error?.message });
    }
  }

  return (
    <CompanyShell
      title="Company Onboarding"
      breadcrumbs={[{ label: 'Company', href: '/company/dashboard' }, { label: 'Onboarding' }]}
      subtitle="Complete all 10 organization verification and readiness steps before commissioning live contributor projects."
    >
      {loading || !org ? (
        <LoadingState label="Loading organization onboarding..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2 h-fit">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#737B91]">
                10-Step Progress
              </span>
              <StatusTag
                label={org.verificationStatus.replace(/_/g, ' ')}
                tone={org.verificationStatus === 'verified' ? 'success' : 'lavender'}
              />
            </div>
            {ONBOARDING_STEPS.map((label, idx) => {
              const num = idx + 1;
              const isCurrent = step === num;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(num)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#F0EBFF] text-[#7143EC] font-semibold'
                      : 'text-[#4C5570] hover:bg-[#F8F8FF]'
                  }`}
                >
                  <span className="font-mono-data w-5 text-right">{num}.</span>
                  <span className="flex-1 truncate">{label}</span>
                  {num < org.onboardingStep && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </aside>

          <section className="lg:col-span-8 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
            <div>
              <span className="text-xs font-semibold text-[#3B63F5]">
                Step {step} of 10
              </span>
              <h2 className="font-display text-xl font-bold text-[#192448] mt-1">
                {ONBOARDING_STEPS[step - 1]}
              </h2>
            </div>

            {step === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Organization Name</span>
                  <input
                    type="text"
                    value={org.name}
                    onChange={(e) => setOrg({ ...org, name: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Legal Entity Name</span>
                  <input
                    type="text"
                    value={org.legalEntityName}
                    onChange={(e) => setOrg({ ...org, legalEntityName: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
              </div>
            )}

            {step === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Industry</span>
                  <input
                    type="text"
                    value={org.industry}
                    onChange={(e) => setOrg({ ...org, industry: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Company Website</span>
                  <input
                    type="url"
                    value={org.website}
                    onChange={(e) => setOrg({ ...org, website: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
              </div>
            )}

            {step === 3 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Country</span>
                  <input
                    type="text"
                    value={org.country}
                    onChange={(e) => setOrg({ ...org, country: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Operating Timezone</span>
                  <input
                    type="text"
                    value={org.timezone}
                    onChange={(e) => setOrg({ ...org, timezone: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
              </div>
            )}

            {step === 4 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Primary Authorized Representative</span>
                  <input
                    type="text"
                    value={org.primaryRepresentative}
                    onChange={(e) =>
                      setOrg({ ...org, primaryRepresentative: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Billing Contact Email</span>
                  <input
                    type="email"
                    value={org.billingContactEmail}
                    onChange={(e) =>
                      setOrg({ ...org, billingContactEmail: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
              </div>
            )}

            {(step === 5 || step === 6) && (
              <div className="space-y-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    {step === 5
                      ? 'AI Training & Model Evaluation Goals (comma-separated)'
                      : 'Preferred Contributor Domains (comma-separated)'}
                  </span>
                  <input
                    type="text"
                    value={
                      step === 5
                        ? org.projectGoals.join(', ')
                        : org.domainFocus.join(', ')
                    }
                    onChange={(e) => {
                      const vals = e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      setOrg(
                        step === 5
                          ? { ...org, projectGoals: vals }
                          : { ...org, domainFocus: vals },
                      );
                    }}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    Expected Workforce Scale
                  </span>
                  <input
                    type="text"
                    value={org.preferredWorkforceSize}
                    onChange={(e) =>
                      setOrg({ ...org, preferredWorkforceSize: e.target.value })
                    }
                    placeholder="e.g. 10–50 verified domain contributors"
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
              </div>
            )}

            {step === 7 && (
              <div className="space-y-4">
                <p className="text-xs text-[#737B91]">
                  Invite colleagues with scoped RBAC permissions (Project Manager, Reviewer, Billing Manager).
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@organization.com"
                    className="flex-1 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
                    className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  >
                    <option value="project_manager">Project Manager</option>
                    <option value="reviewer">QA Reviewer</option>
                    <option value="billing_manager">Billing Manager</option>
                  </select>
                  <Button variant="secondary" size="sm" onClick={handleInviteTeamMember}>
                    Send Invite
                  </Button>
                </div>
              </div>
            )}

            {step === 8 && (
              <div className="space-y-4">
                <label className="block space-y-1 max-w-xs">
                  <span className="text-xs font-semibold text-[#192448]">Preferred Billing Currency</span>
                  <select
                    value={org.billingCurrency}
                    onChange={(e) => setOrg({ ...org, billingCurrency: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  >
                    {['USD', 'EUR', 'GBP', 'CAD', 'AUD'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex items-start gap-2.5 text-xs text-[#4C5570]">
                  <Info className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                  <span>
                    OppSift prepares invoice-ready billing schedules without collecting raw credit card numbers or live payment tokens during frontend setup.
                  </span>
                </div>
              </div>
            )}

            {step === 9 && (
              <div className="space-y-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    Security, PII &amp; Confidentiality Notes
                  </span>
                  <textarea
                    rows={3}
                    value={org.securityNotes}
                    onChange={(e) => setOrg({ ...org, securityNotes: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm text-[#192448]"
                  />
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#192448]">
                  <input
                    type="checkbox"
                    checked={org.confidentialityAccepted}
                    onChange={(e) =>
                      setOrg({ ...org, confidentialityAccepted: e.target.checked })
                    }
                    className="mt-0.5"
                  />
                  <span>
                    We acknowledge OppSift multi-tenant isolation, ethical work-time transparency rules, and data handling terms (Orvantis Group LLC).
                  </span>
                </label>
              </div>
            )}

            {step === 10 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2 text-xs text-[#4C5570]">
                  <div>
                    <strong className="text-[#192448]">Organization:</strong> {org.name} ({org.country})
                  </div>
                  <div>
                    <strong className="text-[#192448]">Representative:</strong> {org.primaryRepresentative}
                  </div>
                  <div>
                    <strong className="text-[#192448]">Current Verification State:</strong>{' '}
                    {org.verificationStatus.replace(/_/g, ' ')} (unverified until operations review)
                  </div>
                </div>
                <Button
                  variant="primary"
                  size="md"
                  loading={saving}
                  onClick={() => saveOnboarding(10, true)}
                >
                  Submit Onboarding for Verification Review
                </Button>
              </div>
            )}

            <div className="pt-4 border-t border-[#ECECF5] flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={saving}
                  onClick={() => saveOnboarding(step, false)}
                >
                  Save Progress
                </Button>
                {step < 10 && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      const next = Math.min(10, step + 1);
                      await saveOnboarding(next, false);
                      setStep(next);
                    }}
                  >
                    Next Step
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </CompanyShell>
  );
}
