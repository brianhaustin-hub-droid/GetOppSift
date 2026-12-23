import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import {
  CheckboxField,
  SelectField,
  TextareaField,
  TextField,
} from '../../components/forms/FormField';
import {
  INTERNATIONAL_COUNTRIES,
  INTERNATIONAL_TIMEZONES,
  SKILL_TAXONOMY,
  countryFlag,
} from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import { useToast } from '../../hooks/useToast';
import {
  ContributorDocument,
  ContributorEducation,
  ContributorExperience,
  ContributorLanguage,
  ContributorProfile,
  ContributorSkill,
  LanguageProficiencyLevel,
} from '../../types/contributorPlatform';

const STEP_TITLES = [
  'Welcome',
  'Personal Information',
  'Professional Background',
  'Education',
  'Skills',
  'Language Skills',
  'Professional Experience',
  'Resume and Portfolio',
  'Review Profile',
  'Completion',
];

const PROFICIENCY_OPTIONS: Array<{ value: LanguageProficiencyLevel; label: string }> = [
  { value: 'basic', label: 'Basic' },
  { value: 'conversational', label: 'Conversational' },
  { value: 'professional', label: 'Professional' },
  { value: 'fluent', label: 'Fluent' },
  { value: 'native', label: 'Native' },
];

export function ContributorOnboardingPage() {
  const { adapter, isPreviewActive } = useContributorSession();
  const { pushToast } = useToast();

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<ContributorProfile | null>(null);
  const [skillSearch, setSkillSearch] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await adapter.profile.getProfile();
      if (!cancelled && res.ok && res.data) {
        setProfile(res.data);
        setConsentChecked(Boolean(res.data.consentAcceptedAt));
      }
      if (!cancelled) setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  const persistDraft = async (patch: Partial<ContributorProfile>) => {
    if (!profile) return;
    setSaving(true);
    const merged = { ...profile, ...patch };
    setProfile(merged);
    const res = await adapter.profile.updateProfile(merged);
    setSaving(false);
    if (!res.ok && res.requiresBackendConnection && !isPreviewActive) {
      pushToast({
        tone: 'info',
        title: 'Local draft only',
        description: res.error?.message,
      });
    } else if (res.ok && res.data) {
      setProfile(res.data);
    }
  };

  const validateCurrentStep = (): boolean => {
    setStepError(null);
    if (!profile) return false;
    if (step === 1) {
      if (!profile.legalName.trim() || !profile.displayName.trim()) {
        setStepError('Enter both your legal name and preferred display name.');
        return false;
      }
      if (!profile.countryCode) {
        setStepError('Select your country of residence.');
        return false;
      }
    }
    if (step === 8 && !consentChecked) {
      setStepError('Confirm the privacy and profile accuracy acknowledgement before completing.');
      return false;
    }
    return true;
  };

  const handleNext = async () => {
    if (!validateCurrentStep() || !profile) return;
    if (step === 8) {
      await persistDraft({
        onboardingCompleted: true,
        onboardingCompletedAt: new Date().toISOString(),
        consentAcceptedAt: new Date().toISOString(),
      });
    } else {
      await persistDraft(profile);
    }
    setStep((prev) => Math.min(STEP_TITLES.length - 1, prev + 1));
  };

  const toggleSkill = (name: string, category: string) => {
    if (!profile) return;
    const exists = profile.skills.some((s) => s.name === name);
    const nextSkills: ContributorSkill[] = exists
      ? profile.skills.filter((s) => s.name !== name)
      : [
          ...profile.skills,
          {
            id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name,
            category,
            selfDeclaredLevel: 'proficient',
            verificationStatus: 'self_declared',
          },
        ];
    setProfile({ ...profile, skills: nextSkills });
  };

  const addEducation = () => {
    if (!profile) return;
    const next: ContributorEducation = {
      id: `edu-${Date.now()}`,
      institution: '',
      qualification: '',
      fieldOfStudy: '',
      startYear: '',
      completionYear: '',
      currentlyStudying: false,
    };
    setProfile({ ...profile, education: [...profile.education, next] });
  };

  const addLanguage = () => {
    if (!profile) return;
    const next: ContributorLanguage = {
      id: `lang-${Date.now()}`,
      language: '',
      reading: 'professional',
      writing: 'professional',
      speaking: 'professional',
      isNativeOrFluent: false,
      translationExperience: '',
    };
    setProfile({ ...profile, languages: [...profile.languages, next] });
  };

  const addExperience = () => {
    if (!profile) return;
    const next: ContributorExperience = {
      id: `exp-${Date.now()}`,
      position: '',
      organization: '',
      startDate: '',
      endDate: '',
      currentRole: false,
      responsibilities: '',
      achievements: '',
      skillsUsed: [],
    };
    setProfile({ ...profile, experience: [...profile.experience, next] });
  };

  const handleLocalResumeSelection = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!profile) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const doc: ContributorDocument = {
      id: `doc-${Date.now()}`,
      fileName: file.name,
      fileSizeBytes: file.size,
      mimeType: file.type || 'application/octet-stream',
      kind: 'resume',
      uploadState: 'local_only_no_storage_configured',
      selectedAt: new Date().toISOString(),
    };
    setProfile({
      ...profile,
      documents: [doc, ...profile.documents.filter((d) => d.kind !== 'resume')],
    });
  };

  const filteredSkillCategories = Object.entries(SKILL_TAXONOMY).filter(
    ([cat, items]) => {
      const q = skillSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        cat.toLowerCase().includes(q) ||
        items.some((i) => i.toLowerCase().includes(q))
      );
    },
  );

  return (
    <ContributorShell
      title="Contributor Onboarding"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Onboarding' },
      ]}
      subtitle="Complete your structured profile so OppSift can evaluate eligibility for future matching workflows."
    >
      {loading || !profile ? (
        <LoadingState label="Preparing onboarding flow..." />
      ) : (
        <div className="space-y-6">
          {/* Step Progress Tracker */}
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
            <div className="flex items-center justify-between gap-4 mb-3">
              <span className="text-xs font-semibold text-[#3B63F5]">
                Step {step + 1} of {STEP_TITLES.length}: {STEP_TITLES[step]}
              </span>
              <span className="font-mono-data text-xs text-[#737B91]">
                {Math.round(((step + 1) / STEP_TITLES.length) * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-10 gap-1.5">
              {STEP_TITLES.map((title, idx) => (
                <button
                  key={title}
                  type="button"
                  title={title}
                  onClick={() => idx <= step && setStep(idx)}
                  className={`h-2 rounded-full transition-colors ${
                    idx <= step ? 'oppsift-primary-gradient cursor-pointer' : 'bg-[#ECECF5]'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Step Card */}
          <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(25,36,72,0.08)] space-y-6">
            {stepError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700"
              >
                {stepError}
              </div>
            )}

            {/* STEP 1 — Welcome */}
            {step === 0 && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl font-bold text-[#192448]">
                  Welcome to OppSift Contributor Onboarding
                </h2>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  OppSift matches subject-matter contributors with AI training,
                  model evaluation, and data verification workflows. Here is how the
                  platform works:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    {
                      title: 'How AI training work operates',
                      body: 'Contributors evaluate outputs, author challenging prompts, review code/STEM reasoning, or annotate structured datasets.',
                    },
                    {
                      title: 'Why skills & assessments matter',
                      body: 'Self-declared skills help recommend relevant assessments; official qualification requires completing structured rubric evaluations.',
                    },
                    {
                      title: 'How projects & compensation are disclosed',
                      body: 'Hourly or task-based rates, currencies, and quality expectations are clearly shown before you accept any project.',
                    },
                    {
                      title: 'Why identity verification is required',
                      body: 'Projects may require verified identity via a dedicated provider to protect dataset integrity and international payout compliance.',
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1.5"
                    >
                      <h3 className="text-sm font-semibold text-[#192448]">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#737B91] leading-relaxed">
                        {item.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 2 — Personal Information */}
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Personal Information
                  </h2>
                  <p className="text-xs text-[#737B91] mt-1">
                    Used for localization, timezone alignment, and country eligibility checks.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TextField
                    label="Legal Full Name"
                    required
                    value={profile.legalName}
                    onChange={(e) => setProfile({ ...profile, legalName: e.target.value })}
                    placeholder="Legal name for verification alignment"
                  />
                  <TextField
                    label="Preferred Display Name"
                    required
                    value={profile.displayName}
                    onChange={(e) => setProfile({ ...profile, displayName: e.target.value })}
                    placeholder="Name shown in workspace"
                  />
                  <SelectField
                    label="Country of Residence"
                    required
                    value={profile.countryCode}
                    onChange={(e) => setProfile({ ...profile, countryCode: e.target.value })}
                    options={[
                      { value: '', label: 'Select country...' },
                      ...INTERNATIONAL_COUNTRIES.map((c) => ({
                        value: c.code,
                        label: `${countryFlag(c.code)} ${c.name}`,
                      })),
                    ]}
                  />
                  <TextField
                    label="City or Region"
                    value={profile.cityOrRegion}
                    onChange={(e) => setProfile({ ...profile, cityOrRegion: e.target.value })}
                    placeholder="Optional"
                  />
                  <SelectField
                    label="Timezone"
                    required
                    value={profile.timezone}
                    onChange={(e) => setProfile({ ...profile, timezone: e.target.value })}
                    options={INTERNATIONAL_TIMEZONES.map((tz) => ({
                      value: tz,
                      label: tz,
                    }))}
                  />
                  <TextField
                    label="Preferred Interface Language"
                    value={profile.preferredLanguage}
                    onChange={(e) =>
                      setProfile({ ...profile, preferredLanguage: e.target.value })
                    }
                    placeholder="English"
                  />
                </div>
                <CheckboxField
                  checked={profile.countryEligibilityConfirmed}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      countryEligibilityConfirmed: e.target.checked,
                    })
                  }
                  label="I confirm that my country of residence above is accurate for project eligibility evaluation."
                />
              </div>
            )}

            {/* STEP 3 — Professional Background */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Professional Background
                  </h2>
                  <p className="text-xs text-[#737B91] mt-1">
                    Both formal employment and academic or independent domain experience are welcome.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SelectField
                    label="Current Professional Status"
                    value={profile.currentProfessionalStatus}
                    onChange={(e) =>
                      setProfile({ ...profile, currentProfessionalStatus: e.target.value })
                    }
                    options={[
                      { value: '', label: 'Select status...' },
                      { value: 'Full-Time Specialist', label: 'Full-Time Specialist' },
                      { value: 'Independent Consultant', label: 'Independent Consultant' },
                      { value: 'Academic / Researcher', label: 'Academic / Researcher' },
                      { value: 'Graduate / University Student', label: 'Graduate / University Student' },
                      { value: 'Between Roles', label: 'Between Roles' },
                    ]}
                  />
                  <TextField
                    label="Primary Industry or Discipline"
                    value={profile.industry}
                    onChange={(e) => setProfile({ ...profile, industry: e.target.value })}
                    placeholder="e.g. Software Engineering, Financial Analysis, Linguistics"
                  />
                  <TextField
                    label="Years of Relevant Experience"
                    type="number"
                    min="0"
                    max="60"
                    value={profile.yearsOfExperience ?? ''}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        yearsOfExperience: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  />
                  <TextField
                    label="Professional Headline"
                    value={profile.headline}
                    onChange={(e) => setProfile({ ...profile, headline: e.target.value })}
                    placeholder="Concise summary of your domain focus"
                  />
                </div>
                <TextareaField
                  label="Professional Summary"
                  rows={4}
                  value={profile.professionalSummary}
                  onChange={(e) =>
                    setProfile({ ...profile, professionalSummary: e.target.value })
                  }
                  placeholder="Describe your domain background, analytical strengths, or research experience..."
                />
              </div>
            )}

            {/* STEP 4 — Education */}
            {step === 3 && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#192448]">
                      Education
                    </h2>
                    <p className="text-xs text-[#737B91] mt-1">
                      Optional — add degrees, certifications, or current study records where relevant.
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={addEducation}>
                    <Plus className="w-4 h-4" />
                    Add Education
                  </Button>
                </div>

                {profile.education.length === 0 ? (
                  <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 text-sm text-[#737B91]">
                    No education entries added yet. Not all opportunities require formal degrees.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {profile.education.map((edu, idx) => (
                      <div
                        key={edu.id}
                        className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#192448]">
                            Education Record #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setProfile({
                                ...profile,
                                education: profile.education.filter((e) => e.id !== edu.id),
                              })
                            }
                            className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <TextField
                            label="Institution"
                            value={edu.institution}
                            onChange={(e) =>
                              setProfile({
                                ...profile,
                                education: profile.education.map((item) =>
                                  item.id === edu.id ? { ...item, institution: e.target.value } : item,
                                ),
                              })
                            }
                          />
                          <TextField
                            label="Qualification / Degree"
                            value={edu.qualification}
                            onChange={(e) =>
                              setProfile({
                                ...profile,
                                education: profile.education.map((item) =>
                                  item.id === edu.id
                                    ? { ...item, qualification: e.target.value }
                                    : item,
                                ),
                              })
                            }
                          />
                          <TextField
                            label="Field of Study"
                            value={edu.fieldOfStudy}
                            onChange={(e) =>
                              setProfile({
                                ...profile,
                                education: profile.education.map((item) =>
                                  item.id === edu.id
                                    ? { ...item, fieldOfStudy: e.target.value }
                                    : item,
                                ),
                              })
                            }
                          />
                          <div className="grid grid-cols-2 gap-3">
                            <TextField
                              label="Start Year"
                              value={edu.startYear}
                              onChange={(e) =>
                                setProfile({
                                  ...profile,
                                  education: profile.education.map((item) =>
                                    item.id === edu.id ? { ...item, startYear: e.target.value } : item,
                                  ),
                                })
                              }
                            />
                            <TextField
                              label="Completion Year"
                              disabled={edu.currentlyStudying}
                              value={edu.completionYear}
                              onChange={(e) =>
                                setProfile({
                                  ...profile,
                                  education: profile.education.map((item) =>
                                    item.id === edu.id
                                      ? { ...item, completionYear: e.target.value }
                                      : item,
                                  ),
                                })
                              }
                            />
                          </div>
                        </div>
                        <CheckboxField
                          checked={edu.currentlyStudying}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              education: profile.education.map((item) =>
                                item.id === edu.id
                                  ? { ...item, currentlyStudying: e.target.checked }
                                  : item,
                              ),
                            })
                          }
                          label="Currently studying here"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STEP 5 — Skills */}
            {step === 4 && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#192448]">
                      Skills &amp; Expertise
                    </h2>
                    <p className="text-xs text-[#737B91] mt-1">
                      Selected skills remain marked as self-declared until verified through an official assessment.
                    </p>
                  </div>
                  <StatusTag label={`${profile.skills.length} selected`} tone="lavender" />
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#737B91] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={skillSearch}
                    onChange={(e) => setSkillSearch(e.target.value)}
                    placeholder="Search across all 26 skill categories..."
                    className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] text-sm focus-visible:outline-none focus-visible:border-[#3B63F5]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[420px] overflow-y-auto pr-1">
                  {filteredSkillCategories.map(([cat, items]) => (
                    <div
                      key={cat}
                      className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2.5"
                    >
                      <div className="text-xs font-semibold text-[#192448]">{cat}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map((item) => {
                          const active = profile.skills.some((s) => s.name === item);
                          return (
                            <button
                              key={item}
                              type="button"
                              onClick={() => toggleSkill(item, cat)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#3B63F5] text-white border-[#3B63F5]'
                                  : 'bg-white text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
                              }`}
                            >
                              {item}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 6 — Language Skills */}
            {step === 5 && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#192448]">
                      Language Skills
                    </h2>
                    <p className="text-xs text-[#737B91] mt-1">
                      Specify reading, writing, and speaking proficiency for multilingual workflows.
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={addLanguage}>
                    <Plus className="w-4 h-4" />
                    Add Language
                  </Button>
                </div>

                <div className="space-y-4">
                  {profile.languages.map((lang) => (
                    <div
                      key={lang.id}
                      className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <TextField
                          label="Language"
                          value={lang.language}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              languages: profile.languages.map((l) =>
                                l.id === lang.id ? { ...l, language: e.target.value } : l,
                              ),
                            })
                          }
                          placeholder="e.g. Spanish"
                        />
                        <SelectField
                          label="Reading"
                          value={lang.reading}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              languages: profile.languages.map((l) =>
                                l.id === lang.id
                                  ? { ...l, reading: e.target.value as LanguageProficiencyLevel }
                                  : l,
                              ),
                            })
                          }
                          options={PROFICIENCY_OPTIONS}
                        />
                        <SelectField
                          label="Writing"
                          value={lang.writing}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              languages: profile.languages.map((l) =>
                                l.id === lang.id
                                  ? { ...l, writing: e.target.value as LanguageProficiencyLevel }
                                  : l,
                              ),
                            })
                          }
                          options={PROFICIENCY_OPTIONS}
                        />
                        <SelectField
                          label="Speaking"
                          value={lang.speaking}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              languages: profile.languages.map((l) =>
                                l.id === lang.id
                                  ? { ...l, speaking: e.target.value as LanguageProficiencyLevel }
                                  : l,
                              ),
                            })
                          }
                          options={PROFICIENCY_OPTIONS}
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <CheckboxField
                          checked={lang.isNativeOrFluent}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              languages: profile.languages.map((l) =>
                                l.id === lang.id
                                  ? { ...l, isNativeOrFluent: e.target.checked }
                                  : l,
                              ),
                            })
                          }
                          label="Native or bilingual fluency"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setProfile({
                              ...profile,
                              languages: profile.languages.filter((l) => l.id !== lang.id),
                            })
                          }
                          className="text-xs text-rose-600 hover:underline cursor-pointer self-start"
                        >
                          Remove Language
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 7 — Professional Experience */}
            {step === 6 && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#192448]">
                      Professional Experience
                    </h2>
                    <p className="text-xs text-[#737B91] mt-1">
                      Include employment, freelance, or relevant project work.
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={addExperience}>
                    <Plus className="w-4 h-4" />
                    Add Experience
                  </Button>
                </div>

                {profile.experience.length === 0 ? (
                  <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 text-sm text-[#737B91]">
                    No work experience records added yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {profile.experience.map((exp) => (
                      <div
                        key={exp.id}
                        className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <TextField
                            label="Position / Role"
                            value={exp.position}
                            onChange={(e) =>
                              setProfile({
                                ...profile,
                                experience: profile.experience.map((x) =>
                                  x.id === exp.id ? { ...x, position: e.target.value } : x,
                                ),
                              })
                            }
                          />
                          <TextField
                            label="Organization"
                            value={exp.organization}
                            onChange={(e) =>
                              setProfile({
                                ...profile,
                                experience: profile.experience.map((x) =>
                                  x.id === exp.id ? { ...x, organization: e.target.value } : x,
                                ),
                              })
                            }
                          />
                        </div>
                        <TextareaField
                          label="Responsibilities & Achievements"
                          rows={2}
                          value={exp.responsibilities}
                          onChange={(e) =>
                            setProfile({
                              ...profile,
                              experience: profile.experience.map((x) =>
                                x.id === exp.id ? { ...x, responsibilities: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setProfile({
                              ...profile,
                              experience: profile.experience.filter((x) => x.id !== exp.id),
                            })
                          }
                          className="text-xs text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove Entry
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STEP 8 — Resume & Portfolio */}
            {step === 7 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Resume &amp; Portfolio
                  </h2>
                  <p className="text-xs text-[#737B91] mt-1">
                    Add professional links and optionally select a local resume file.
                    Remote file storage is not activated yet, so selected files remain
                    local to this session and are never falsely marked as uploaded.
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F8F8FF] border border-dashed border-[#3B63F5]/35 p-5 space-y-3">
                  <label className="block text-sm font-semibold text-[#192448]">
                    Resume File (Local Selection Preview)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    onChange={handleLocalResumeSelection}
                    className="block w-full text-xs text-[#737B91] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border file:border-[#ECECF5] file:text-xs file:font-semibold file:bg-white file:text-[#192448] hover:file:bg-[#F0EBFF]"
                  />
                  {profile.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-xl bg-white border border-[#ECECF5] px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[#3B63F5] shrink-0" />
                        <span className="text-xs font-medium text-[#192448] truncate">
                          {doc.fileName}
                        </span>
                      </div>
                      <StatusTag
                        label="Selected locally — storage not connected"
                        tone="warning"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TextField
                    label="Portfolio URL"
                    type="url"
                    value={profile.portfolioUrl}
                    onChange={(e) => setProfile({ ...profile, portfolioUrl: e.target.value })}
                    placeholder="https://portfolio.example.com"
                  />
                  <TextField
                    label="GitHub Profile"
                    type="url"
                    value={profile.githubUrl}
                    onChange={(e) => setProfile({ ...profile, githubUrl: e.target.value })}
                    placeholder="https://github.com/username"
                  />
                  <TextField
                    label="Personal Website"
                    type="url"
                    value={profile.personalWebsite}
                    onChange={(e) =>
                      setProfile({ ...profile, personalWebsite: e.target.value })
                    }
                    placeholder="https://example.com"
                  />
                </div>
              </div>
            )}

            {/* STEP 9 — Review Profile */}
            {step === 8 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Review Your Profile
                  </h2>
                  <p className="text-xs text-[#737B91] mt-1">
                    Confirm your details before finishing onboarding. You can jump back to any section.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#737B91]">Personal</span>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="text-xs font-semibold text-[#3B63F5] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <p className="font-semibold text-[#192448]">{profile.legalName || 'Not provided'}</p>
                    <p className="text-xs text-[#737B91]">
                      {profile.countryCode || 'Country unset'} · {profile.timezone}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#737B91]">Skills &amp; Languages</span>
                      <button
                        type="button"
                        onClick={() => setStep(4)}
                        className="text-xs font-semibold text-[#3B63F5] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <p className="font-semibold text-[#192448]">
                      {profile.skills.length} self-declared skills
                    </p>
                    <p className="text-xs text-[#737B91]">
                      {profile.languages.length} language entries
                    </p>
                  </div>
                </div>

                <CheckboxField
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  label={
                    <>
                      I confirm my profile information is accurate and acknowledge OppSift&apos;s{' '}
                      <Link to="/privacy" className="text-[#3B63F5] hover:underline">
                        Privacy Policy
                      </Link>
                      . I understand completing onboarding does not automatically grant project access.
                    </>
                  }
                />
              </div>
            )}

            {/* STEP 10 — Completion */}
            {step === 9 && (
              <div className="py-4 text-center space-y-5 max-w-xl mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h2 className="font-display text-2xl font-bold text-[#192448]">
                  Onboarding Profile Recorded
                </h2>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  Your contributor profile is saved in this workspace. Completing
                  onboarding does not automatically grant paid project access—next
                  steps include verification and qualification assessments.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-xs">
                  <Link
                    to="/contributor/verification"
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 hover:border-[#3B63F5]/40"
                  >
                    <div className="font-semibold text-[#192448]">
                      Identity &amp; LinkedIn Verification
                    </div>
                    <div className="text-[#737B91] mt-0.5">
                      Inspect verification steps and submission rules
                    </div>
                  </Link>
                  <Link
                    to="/contributor/assessments"
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 hover:border-[#3B63F5]/40"
                  >
                    <div className="font-semibold text-[#192448]">
                      Assessment Centre
                    </div>
                    <div className="text-[#737B91] mt-0.5">
                      Inspect qualification formats and practice rubrics
                    </div>
                  </Link>
                </div>
                <div className="pt-2">
                  <LinkButton to="/contributor/dashboard" variant="primary" size="md">
                    Return to Dashboard
                  </LinkButton>
                </div>
              </div>
            )}

            {/* Navigation Footer */}
            {step < 9 && (
              <div className="pt-4 border-t border-[#ECECF5] flex items-center justify-between gap-4">
                <Button
                  variant="secondary"
                  size="md"
                  disabled={step === 0}
                  onClick={() => setStep((prev) => Math.max(0, prev - 1))}
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>

                <Button
                  variant="primary"
                  size="md"
                  loading={saving}
                  onClick={handleNext}
                >
                  {step === 0
                    ? 'Continue'
                    : step === 8
                      ? 'Complete Onboarding'
                      : 'Save & Continue'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </ContributorShell>
  );
}
