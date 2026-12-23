import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import {
  SelectField,
  TextareaField,
  TextField,
} from '../../components/forms/FormField';
import {
  INTERNATIONAL_COUNTRIES,
  INTERNATIONAL_TIMEZONES,
  countryFlag,
} from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import { useToast } from '../../hooks/useToast';
import { LinkedInLogo } from '../../components/logos/LinkedInLogo';
import {
  ContributorProfile,
  ContributorVerification,
  LinkedInVerification,
} from '../../types/contributorPlatform';
import {
  getIdentityLabel,
  getIdentityTone,
  getLinkedInLabel,
  getLinkedInTone,
} from '../../utils/verificationStatus';

type ProfileTab =
  | 'overview'
  | 'personal'
  | 'experience'
  | 'education'
  | 'skills'
  | 'languages'
  | 'portfolio';

const TAB_ROUTES: Array<{ id: ProfileTab; label: string; to: string }> = [
  { id: 'overview', label: 'Overview', to: '/contributor/profile' },
  { id: 'personal', label: 'Personal Details', to: '/contributor/profile/personal' },
  { id: 'experience', label: 'Experience', to: '/contributor/profile/experience' },
  { id: 'education', label: 'Education', to: '/contributor/profile/education' },
  { id: 'skills', label: 'Skills', to: '/contributor/profile/skills' },
  { id: 'languages', label: 'Languages', to: '/contributor/profile/languages' },
  { id: 'portfolio', label: 'Resume & Portfolio', to: '/contributor/profile/portfolio' },
];

export function ContributorProfilePage() {
  const location = useLocation();
  const { adapter, isPreviewActive } = useContributorSession();
  const { pushToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedProfile, setSavedProfile] = useState<ContributorProfile | null>(null);
  const [draft, setDraft] = useState<ContributorProfile | null>(null);
  const [identity, setIdentity] = useState<ContributorVerification | null>(null);
  const [linkedin, setLinkedin] = useState<LinkedInVerification | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const activeTab: ProfileTab = location.pathname.endsWith('/personal')
    ? 'personal'
    : location.pathname.endsWith('/experience')
      ? 'experience'
      : location.pathname.endsWith('/education')
        ? 'education'
        : location.pathname.endsWith('/skills')
          ? 'skills'
          : location.pathname.endsWith('/languages')
            ? 'languages'
            : location.pathname.endsWith('/portfolio')
              ? 'portfolio'
              : 'overview';

  const isDirty =
    Boolean(savedProfile && draft) &&
    JSON.stringify(savedProfile) !== JSON.stringify(draft);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [pRes, idRes, liRes] = await Promise.all([
        adapter.profile.getProfile(),
        adapter.verification.getIdentityVerification(),
        adapter.verification.getLinkedInVerification(),
      ]);
      if (cancelled) return;
      if (pRes.ok && pRes.data) {
        setSavedProfile(pRes.data);
        setDraft(pRes.data);
      }
      if (idRes.ok && idRes.data) setIdentity(idRes.data);
      if (liRes.ok && liRes.data) setLinkedin(liRes.data);
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  const handleSave = async () => {
    if (!draft) return;
    setValidationError(null);
    if (!draft.displayName.trim()) {
      setValidationError('Display name is required.');
      return;
    }

    setSaving(true);
    const res = await adapter.profile.updateProfile(draft);
    setSaving(false);
    if (res.ok && res.data) {
      setSavedProfile(res.data);
      setDraft(res.data);
      pushToast({
        tone: 'success',
        title: isPreviewActive ? 'Preview profile updated' : 'Profile updated',
      });
    } else {
      pushToast({
        tone: 'info',
        title: 'Save requires backend storage',
        description: res.error?.message,
      });
    }
  };

  const handleCancel = () => {
    if (savedProfile) {
      setDraft(savedProfile);
      setValidationError(null);
    }
  };

  return (
    <ContributorShell
      title="My Profile"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'My Profile' },
      ]}
      subtitle="Manage your professional background, self-declared skills, languages, and verification records."
      actions={
        isDirty ? (
          <>
            <Button variant="secondary" size="sm" onClick={handleCancel}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" loading={saving} onClick={handleSave}>
              Save Changes
            </Button>
          </>
        ) : undefined
      }
    >
      {/* Profile Sub-Navigation */}
      <nav
        aria-label="Profile sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {TAB_ROUTES.map((tab) => (
          <NavLink
            key={tab.id}
            to={tab.to}
            end={tab.id === 'overview'}
            className={({ isActive }) =>
              `px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border transition-colors ${
                isActive
                  ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/25 font-semibold'
                  : 'bg-white text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      {isDirty && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-800 flex items-center justify-between gap-4">
          <span>You have unsaved changes in your profile.</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCancel}
              className="underline cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="font-semibold underline cursor-pointer"
            >
              Save now
            </button>
          </div>
        </div>
      )}

      {validationError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700"
        >
          {validationError}
        </div>
      )}

      {loading || !draft ? (
        <LoadingState label="Loading contributor profile..." />
      ) : (
        <div className="space-y-6">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#192448]">
                      {draft.displayName || 'Unnamed Contributor'}
                    </h2>
                    <p className="text-sm text-[#737B91] mt-0.5">
                      {draft.headline || 'Add a professional headline in Personal Details'}
                    </p>
                  </div>
                  <StatusTag
                    label={
                      draft.onboardingCompleted
                        ? 'Onboarding completed'
                        : 'Onboarding incomplete'
                    }
                    tone={draft.onboardingCompleted ? 'success' : 'neutral'}
                  />
                </div>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  {draft.professionalSummary ||
                    'No professional summary recorded yet.'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#ECECF5] text-xs">
                  <div>
                    <span className="text-[#737B91] block">Country &amp; Timezone</span>
                    <span className="font-semibold text-[#192448]">
                      {draft.countryCode || 'Unset'} · {draft.timezone}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#737B91] block">Self-Declared Skills</span>
                    <span className="font-semibold text-[#192448]">
                      {draft.skills.length} skills
                    </span>
                  </div>
                  <div>
                    <span className="text-[#737B91] block">Languages</span>
                    <span className="font-semibold text-[#192448]">
                      {draft.languages.length} listed
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  Verification Statuses
                </h3>
                <div className="space-y-3 text-sm">
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#192448]">Identity Document</div>
                      <Link
                        to="/contributor/verification/identity"
                        className="text-xs text-[#3B63F5] hover:underline"
                      >
                        View details
                      </Link>
                    </div>
                    <StatusTag
                      label={getIdentityLabel(identity?.status || 'not_started')}
                      tone={getIdentityTone(identity?.status || 'not_started')}
                    />
                  </div>

                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-[#192448]">
                        <LinkedInLogo size="xs" />
                        <span>LinkedIn Profile</span>
                      </div>
                      <Link
                        to="/contributor/verification/linkedin"
                        className="text-xs text-[#3B63F5] hover:underline"
                      >
                        Manage review
                      </Link>
                    </div>
                    <StatusTag
                      label={getLinkedInLabel(linkedin?.status || 'not_submitted')}
                      tone={getLinkedInTone(linkedin?.status || 'not_submitted')}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'personal' && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Personal Details &amp; Work Preferences
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <TextField
                  label="Legal Full Name"
                  value={draft.legalName}
                  onChange={(e) => setDraft({ ...draft, legalName: e.target.value })}
                />
                <TextField
                  label="Display Name"
                  required
                  value={draft.displayName}
                  onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                />
                <SelectField
                  label="Country"
                  value={draft.countryCode}
                  onChange={(e) => setDraft({ ...draft, countryCode: e.target.value })}
                  options={[
                    { value: '', label: 'Select country...' },
                    ...INTERNATIONAL_COUNTRIES.map((c) => ({ value: c.code, label: `${countryFlag(c.code)} ${c.name}` })),
                  ]}
                />
                <SelectField
                  label="Timezone"
                  value={draft.timezone}
                  onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                  options={INTERNATIONAL_TIMEZONES.map((tz) => ({ value: tz, label: tz }))}
                />
                <TextField
                  label="Headline"
                  value={draft.headline}
                  onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
                />
                <TextField
                  label="Weekly Availability"
                  value={draft.workPreferences.weeklyHoursAvailable}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      workPreferences: {
                        ...draft.workPreferences,
                        weeklyHoursAvailable: e.target.value,
                      },
                    })
                  }
                />
              </div>
              <TextareaField
                label="Professional Summary"
                rows={4}
                value={draft.professionalSummary}
                onChange={(e) =>
                  setDraft({ ...draft, professionalSummary: e.target.value })
                }
              />
            </div>
          )}

          {activeTab === 'skills' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#192448]">
                      Skills Passport &amp; Verification Tiers
                    </h2>
                    <p className="text-xs text-[#737B91] mt-0.5">
                      OppSift clearly separates self-declared skills from assessment-tested results, verified credentials, and project-specific qualifications.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      to="/contributor/portfolio/builder"
                      className="text-xs font-semibold text-[#7143EC] hover:underline"
                    >
                      Sync to Expert Portfolio
                    </Link>
                    <Link
                      to="/contributor/onboarding"
                      className="text-xs font-semibold text-[#3B63F5] hover:underline"
                    >
                      Edit Skills in Onboarding
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      tier: 'Self-declared',
                      note: 'Added by you during onboarding or profile editing.',
                      count: draft.skills.filter((s) => s.verificationStatus !== 'verified').length,
                      tone: 'neutral' as const,
                    },
                    {
                      tier: 'Assessment-tested',
                      note: 'Earned only from official server-scored assessments.',
                      count: 0,
                      tone: 'info' as const,
                    },
                    {
                      tier: 'Verified credential',
                      note: 'Identity or LinkedIn review confirmed by specialists.',
                      count:
                        (identity?.status === 'verified' ? 1 : 0) +
                        (linkedin?.status === 'verified' ? 1 : 0),
                      tone: 'success' as const,
                    },
                    {
                      tier: 'Project qualification',
                      note: 'Project-specific training & onboarding completed.',
                      count: 0,
                      tone: 'lavender' as const,
                    },
                  ].map((item) => (
                    <div
                      key={item.tier}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#192448]">{item.tier}</span>
                        <StatusTag label={String(item.count)} tone={item.tone} />
                      </div>
                      <p className="text-[11px] text-[#737B91] leading-relaxed">{item.note}</p>
                    </div>
                  ))}
                </div>

                {draft.skills.length === 0 ? (
                  <p className="text-sm text-[#737B91]">No skills recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#ECECF5]">
                    {draft.skills.map((skill) => (
                      <div
                        key={skill.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#192448]">
                            {skill.name}
                          </div>
                          <div className="text-xs text-[#737B91]">
                            {skill.category} · Level: {skill.selfDeclaredLevel}
                          </div>
                        </div>
                        <StatusTag
                          label={
                            skill.verificationStatus === 'verified'
                              ? 'Verified credential'
                              : 'Self-declared (unverified)'
                          }
                          tone={skill.verificationStatus === 'verified' ? 'success' : 'neutral'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  Reusable Application Readiness Checklist
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5">
                    <span className="text-[#737B91] block">Profile Completeness</span>
                    <span className="font-semibold text-[#192448]">
                      {draft.legalName && draft.countryCode ? 'Core details ready' : 'Needs completion'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5">
                    <span className="text-[#737B91] block">Identity Check</span>
                    <span className="font-semibold text-[#192448]">
                      {(identity?.status || 'not_started').replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5">
                    <span className="text-[#737B91] block">LinkedIn Review</span>
                    <span className="font-semibold text-[#192448]">
                      {(linkedin?.status || 'not_submitted').replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'education' && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Education &amp; Certifications
                </h2>
                <Link
                  to="/contributor/onboarding"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  Edit in Onboarding
                </Link>
              </div>
              {draft.education.length === 0 ? (
                <p className="text-sm text-[#737B91]">No education records added.</p>
              ) : (
                <div className="space-y-3">
                  {draft.education.map((edu) => (
                    <div
                      key={edu.id}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4"
                    >
                      <div className="text-sm font-semibold text-[#192448]">
                        {edu.qualification} — {edu.fieldOfStudy}
                      </div>
                      <div className="text-xs text-[#737B91] mt-0.5">
                        {edu.institution} ({edu.startYear} –{' '}
                        {edu.currentlyStudying ? 'Present' : edu.completionYear})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'experience' && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Work &amp; Project Experience
                </h2>
                <Link
                  to="/contributor/onboarding"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  Edit in Onboarding
                </Link>
              </div>
              {draft.experience.length === 0 ? (
                <p className="text-sm text-[#737B91]">No experience entries added.</p>
              ) : (
                <div className="space-y-3">
                  {draft.experience.map((exp) => (
                    <div
                      key={exp.id}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1"
                    >
                      <div className="text-sm font-semibold text-[#192448]">
                        {exp.position} · {exp.organization}
                      </div>
                      <div className="text-xs text-[#737B91]">{exp.responsibilities}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'languages' && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Languages
                </h2>
                <Link
                  to="/contributor/onboarding"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  Edit in Onboarding
                </Link>
              </div>
              {draft.languages.length === 0 ? (
                <p className="text-sm text-[#737B91]">No language skills recorded.</p>
              ) : (
                <div className="space-y-3">
                  {draft.languages.map((lang) => (
                    <div
                      key={lang.id}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#192448]">
                          {lang.language}
                        </div>
                        <div className="text-xs text-[#737B91]">
                          Reading: {lang.reading} · Writing: {lang.writing} · Speaking:{' '}
                          {lang.speaking}
                        </div>
                      </div>
                      {lang.isNativeOrFluent && (
                        <StatusTag label="Native / Fluent (Self-declared)" tone="neutral" />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'portfolio' && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Resume &amp; Portfolio Links
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <TextField
                  label="Portfolio URL"
                  value={draft.portfolioUrl}
                  onChange={(e) => setDraft({ ...draft, portfolioUrl: e.target.value })}
                />
                <TextField
                  label="GitHub URL"
                  value={draft.githubUrl}
                  onChange={(e) => setDraft({ ...draft, githubUrl: e.target.value })}
                />
                <TextField
                  label="Personal Website"
                  value={draft.personalWebsite}
                  onChange={(e) => setDraft({ ...draft, personalWebsite: e.target.value })}
                />
              </div>
              {draft.documents.length === 0 ? (
                <p className="text-xs text-[#737B91]">
                  No local resume file selected. Remote document upload requires a
                  configured storage provider.
                </p>
              ) : (
                <div className="space-y-2">
                  {draft.documents.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-4 py-3 flex items-center justify-between"
                    >
                      <span className="text-xs font-medium text-[#192448]">{d.fileName}</span>
                      <StatusTag
                        label={
                          d.uploadState === 'uploaded'
                            ? 'Uploaded'
                            : 'Local selection only'
                        }
                        tone="warning"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </ContributorShell>
  );
}
