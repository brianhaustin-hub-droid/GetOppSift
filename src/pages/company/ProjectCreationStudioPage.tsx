import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  ProjectMilestoneItem,
  ProjectQualityMode,
  ProjectWorkflowType,
} from '../../types/platformExtended';

const WORKFLOW_TYPES: ProjectWorkflowType[] = [
  'Data annotation',
  'Image labeling',
  'Video annotation',
  'Audio transcription',
  'Text classification',
  'Entity recognition',
  'Prompt writing',
  'Response evaluation',
  'Side-by-side comparison',
  'RLHF ranking',
  'Fact-checking',
  'Red-teaming',
  'Safety evaluation',
  'Code review',
  'Software engineering evaluation',
  'Mathematical reasoning',
  'Translation and localization',
  'Domain expert review',
  'Custom AI workflow',
];

const DOMAIN_AREAS = [
  'Software Engineering',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Healthcare / Medical',
  'Legal',
  'Finance',
  'Accounting',
  'Linguistics / Languages',
  'Creative Writing',
  'Education',
  'Customer Support',
  'Sales & Marketing',
  'Business Operations',
  'Design & UX',
  'Audio & Speech',
  'Computer Vision',
  'Safety & Ethics',
  'General Reasoning',
];

const DATA_TYPES = [
  'Text',
  'JSON',
  'CSV',
  'Images',
  'Audio',
  'Video',
  'Code',
  'Documents / PDFs',
  'Prompts and completions',
];

const STUDIO_STEPS = [
  'Project Overview',
  'AI Workflow Type',
  'Domain & Subject Areas',
  'Contributor Requirements',
  'Data & Asset Types',
  'Workforce & Visibility',
  'Schedule & Milestones',
  'Compensation & Budget',
  'Quality & Rubrics',
  'Privacy & IP Terms',
  'Review & Submit',
];

export function ProjectCreationStudioPage() {
  const navigate = useNavigate();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [workflowType, setWorkflowType] = useState<ProjectWorkflowType>('Response evaluation');
  const [domains, setDomains] = useState<string[]>(['Software Engineering']);
  const [requiredSkillsText, setRequiredSkillsText] = useState('TypeScript, Rubric Evaluation');
  const [requiredLanguagesText, setRequiredLanguagesText] = useState('English');
  const [eligibleCountriesText, setEligibleCountriesText] = useState('Global (Remote)');
  const [experienceLevel, setExperienceLevel] = useState<
    'entry' | 'intermediate' | 'senior' | 'specialist'
  >('intermediate');
  const [identityRequired, setIdentityRequired] = useState(true);
  const [linkedInRequired, setLinkedInRequired] = useState(false);
  const [assessmentRequired, setAssessmentRequired] = useState(true);
  const [dataTypes, setDataTypes] = useState<string[]>(['Prompts and completions', 'Code']);
  const [targetContributorCount, setTargetContributorCount] = useState(10);
  const [visibility, setVisibility] = useState<'public' | 'invite_only' | 'qualified_pool'>(
    'qualified_pool',
  );
  const [startDate, setStartDate] = useState('2027-01-05');
  const [endDate, setEndDate] = useState('2027-02-28');
  const [expectedWeeklyHours, setExpectedWeeklyHours] = useState(20);
  const [milestones, setMilestones] = useState<ProjectMilestoneItem[]>([
    {
      id: 'ms-init',
      title: 'Initial Calibration Batch',
      dueDate: '2027-01-15',
      deliverableSummary: 'Verify annotator alignment on first 25 items.',
      status: 'pending',
    },
  ]);
  const [compensationModel, setCompensationModel] = useState<'hourly' | 'task_based'>('hourly');
  const [rateAmount, setRateAmount] = useState<string>('45');
  const [currency, setCurrency] = useState('USD');
  const [estimatedTaskCount, setEstimatedTaskCount] = useState(200);
  const [estimatedHoursTotal, setEstimatedHoursTotal] = useState(100);
  const [qualityMode, setQualityMode] = useState<ProjectQualityMode>('double_review');
  const [samplingPercentage, setSamplingPercentage] = useState(25);
  const [rubricCriteriaText, setRubricCriteriaText] = useState(
    'Factual accuracy, Completeness, Rubric adherence',
  );
  const [confidentialityAgreed, setConfidentialityAgreed] = useState(false);
  const [ipTermsAgreed, setIpTermsAgreed] = useState(false);

  const numericRate = rateAmount.trim() === '' ? null : Number(rateAmount);
  const calculatedCap =
    numericRate !== null && !Number.isNaN(numericRate)
      ? compensationModel === 'hourly'
        ? numericRate * estimatedHoursTotal
        : numericRate * estimatedTaskCount
      : null;

  function toggleArrayItem(arr: string[], item: string, setter: (v: string[]) => void) {
    setter(arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item]);
  }

  async function handleSaveOrSubmit(action: 'draft' | 'submit') {
    if (title.trim().length < 4 || shortDescription.trim().length < 15) {
      pushToast({
        tone: 'error',
        title: 'Complete project overview fields',
        description: 'Enter a project title (4+ chars) and description (15+ chars).',
      });
      setStep(1);
      return;
    }
    if (!startDate || !endDate || Date.parse(endDate) < Date.parse(startDate)) {
      pushToast({
        tone: 'error',
        title: 'Check project schedule dates',
        description: 'Enter a valid start date and an end date on or after the start date.',
      });
      setStep(7);
      return;
    }
    if (action === 'submit' && (!confidentialityAgreed || !ipTermsAgreed)) {
      pushToast({
        tone: 'error',
        title: 'Terms acceptance required',
        description: 'Confirm confidentiality and IP terms before submitting.',
      });
      setStep(10);
      return;
    }

    setSubmitting(true);
    const res = await platformApiFetch<{ project: { id: string } }>('/api/v1/companies/projects', {
      method: 'POST',
      token: sessionToken,
      body: {
        title: title.trim(),
        shortDescription: shortDescription.trim(),
        workflowType,
        domains: domains.length > 0 ? domains : ['General Reasoning'],
        requiredSkills: requiredSkillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        requiredLanguages: requiredLanguagesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        eligibleCountries: eligibleCountriesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        experienceLevel,
        identityVerificationRequired: identityRequired,
        linkedInVerificationRequired: linkedInRequired,
        assessmentRequired,
        dataTypes: dataTypes.length > 0 ? dataTypes : ['Text'],
        targetContributorCount,
        visibility,
        startDate,
        endDate,
        expectedWeeklyHours,
        milestones,
        compensationModel,
        rateAmount: numericRate !== null && !Number.isNaN(numericRate) ? numericRate : null,
        currency,
        estimatedTaskCount,
        estimatedHoursTotal,
        qualityMode,
        samplingPercentage,
        rubricCriteria: rubricCriteriaText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        confidentialityAgreed,
        ipTermsAgreed,
        submitAction: action,
      },
    });
    setSubmitting(false);

    if (res.ok && res.data) {
      pushToast({
        tone: 'success',
        title: action === 'submit' ? 'Project submitted for review' : 'Project draft saved',
      });
      navigate(`/company/projects/${res.data.project.id}`);
    } else {
      pushToast({ tone: 'error', title: 'Unable to save project', description: res.error?.message });
    }
  }

  return (
    <CompanyShell
      title="Project Creation Studio"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Projects', href: '/company/projects' },
        { label: 'New Project Studio' },
      ]}
      subtitle="Configure AI workflow scope, domain criteria, workforce budget calculation, and quality assurance sampling in 11 structured steps."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-3 rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1 h-fit">
          <div className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-[#737B91]">
            11-Step Studio
          </div>
          {STUDIO_STEPS.map((label, idx) => {
            const num = idx + 1;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(num)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
                  step === num
                    ? 'bg-[#F0EBFF] text-[#7143EC] font-semibold'
                    : 'text-[#4C5570] hover:bg-[#F8F8FF]'
                }`}
              >
                <span className="font-mono-data w-4 text-right">{num}.</span>
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </aside>

        <section className="lg:col-span-9 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
          <div>
            <span className="text-xs font-semibold text-[#3B63F5]">Step {step} of 11</span>
            <h2 className="font-display text-xl font-bold text-[#192448] mt-1">
              {STUDIO_STEPS[step - 1]}
            </h2>
          </div>

          {step === 1 && (
            <div className="space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Project Title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. TypeScript & API Security Evaluation Cohort"
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">
                  Detailed Project Objective &amp; Instructions Summary
                </span>
                <textarea
                  rows={5}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Describe evaluation criteria, deliverable expectations, and contributor scope..."
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm text-[#192448]"
                />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {WORKFLOW_TYPES.map((wf) => (
                <button
                  key={wf}
                  type="button"
                  onClick={() => setWorkflowType(wf)}
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium text-left cursor-pointer ${
                    workflowType === wf
                      ? 'bg-[#F0EBFF] border-[#7143EC] text-[#7143EC] font-semibold'
                      : 'bg-[#F8F8FF] border-[#ECECF5] text-[#192448]'
                  }`}
                >
                  {wf}
                </button>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {DOMAIN_AREAS.map((dom) => {
                const selected = domains.includes(dom);
                return (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => toggleArrayItem(domains, dom, setDomains)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium text-left cursor-pointer ${
                      selected
                        ? 'bg-[#F0EBFF] border-[#7143EC] text-[#7143EC] font-semibold'
                        : 'bg-[#F8F8FF] border-[#ECECF5] text-[#4C5570]'
                    }`}
                  >
                    {dom}
                  </button>
                );
              })}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    Required Skills (comma-separated)
                  </span>
                  <input
                    type="text"
                    value={requiredSkillsText}
                    onChange={(e) => setRequiredSkillsText(e.target.value)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    Required Languages
                  </span>
                  <input
                    type="text"
                    value={requiredLanguagesText}
                    onChange={(e) => setRequiredLanguagesText(e.target.value)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Eligible Countries</span>
                  <input
                    type="text"
                    value={eligibleCountriesText}
                    onChange={(e) => setEligibleCountriesText(e.target.value)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Experience Level</span>
                  <select
                    value={experienceLevel}
                    onChange={(e) =>
                      setExperienceLevel(e.target.value as typeof experienceLevel)
                    }
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  >
                    <option value="entry">Entry</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="senior">Senior</option>
                    <option value="specialist">Domain Specialist (PhD / Licensed)</option>
                  </select>
                </label>
              </div>
              <div className="space-y-2 pt-2 text-xs text-[#192448]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={identityRequired}
                    onChange={(e) => setIdentityRequired(e.target.checked)}
                  />
                  Require Identity Verification before contributor onboarding
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkedInRequired}
                    onChange={(e) => setLinkedInRequired(e.target.checked)}
                  />
                  Require verified public LinkedIn profile check
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assessmentRequired}
                    onChange={(e) => setAssessmentRequired(e.target.checked)}
                  />
                  Require passed qualification assessment prior to production tasks
                </label>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {DATA_TYPES.map((dt) => {
                  const selected = dataTypes.includes(dt);
                  return (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => toggleArrayItem(dataTypes, dt, setDataTypes)}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-medium text-left cursor-pointer ${
                        selected
                          ? 'bg-[#F0EBFF] border-[#7143EC] text-[#7143EC] font-semibold'
                          : 'bg-[#F8F8FF] border-[#ECECF5] text-[#4C5570]'
                      }`}
                    >
                      {dt}
                    </button>
                  );
                })}
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex items-start gap-2.5 text-xs text-[#4C5570]">
                <Info className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                <span>
                  Register dataset schemas and retention policies inside Company Datasets after creating your project. Raw external cloud buckets are not fabricated here.
                </span>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">
                  Target Contributor Count
                </span>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={targetContributorCount}
                  onChange={(e) => setTargetContributorCount(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">
                  Project Visibility
                </span>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as typeof visibility)}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                >
                  <option value="qualified_pool">Qualified Contributor Pool</option>
                  <option value="invite_only">Invite Only (Direct Talent Selection)</option>
                  <option value="public">Public Opportunities Directory</option>
                </select>
              </label>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Target Start Date</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Target End Date</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Weekly Commitment (hrs)</span>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={expectedWeeklyHours}
                    onChange={(e) => setExpectedWeeklyHours(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                  />
                </label>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#192448]">Milestones</span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setMilestones([
                        ...milestones,
                        {
                          id: `ms-${Date.now().toString(36)}`,
                          title: `Milestone ${milestones.length + 1}`,
                          dueDate: endDate,
                          deliverableSummary: 'Reviewed batch sign-off',
                          status: 'pending',
                        },
                      ])
                    }
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Milestone
                  </Button>
                </div>
                {milestones.map((m, idx) => (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="text"
                      value={m.title}
                      onChange={(e) =>
                        setMilestones(
                          milestones.map((item, i) =>
                            i === idx ? { ...item, title: e.target.value } : item,
                          ),
                        )
                      }
                      className="flex-1 min-w-[180px] rounded-lg border border-[#ECECF5] bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="date"
                      value={m.dueDate}
                      onChange={(e) =>
                        setMilestones(
                          milestones.map((item, i) =>
                            i === idx ? { ...item, dueDate: e.target.value } : item,
                          ),
                        )
                      }
                      className="rounded-lg border border-[#ECECF5] bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setMilestones(milestones.filter((item) => item.id !== m.id))
                      }
                      className="text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Compensation Model</span>
                  <select
                    value={compensationModel}
                    onChange={(e) =>
                      setCompensationModel(e.target.value as 'hourly' | 'task_based')
                    }
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  >
                    <option value="hourly">Hourly specialist rate</option>
                    <option value="task_based">Per-accepted deliverable</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    Rate ({currency})
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={rateAmount}
                    onChange={(e) => setRateAmount(e.target.value)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm font-mono-data text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Currency</span>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  >
                    {['USD', 'EUR', 'GBP', 'CAD', 'AUD'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    Estimated Hours Total
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={estimatedHoursTotal}
                    onChange={(e) => setEstimatedHoursTotal(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm font-mono-data text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    Estimated Task Count
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={estimatedTaskCount}
                    onChange={(e) => setEstimatedTaskCount(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm font-mono-data text-[#192448]"
                  />
                </label>
              </div>
              <div className="rounded-2xl bg-[#F0EBFF]/60 border border-[#7143EC]/25 p-4 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#192448]">
                  Calculated Budget Estimate (from your inputs)
                </span>
                <span className="font-mono-data text-lg font-bold text-[#7143EC]">
                  {calculatedCap !== null ? `${currency} ${calculatedCap.toLocaleString()}` : 'Not specified'}
                </span>
              </div>
            </div>
          )}

          {step === 9 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">QA Verification Mode</span>
                  <select
                    value={qualityMode}
                    onChange={(e) => setQualityMode(e.target.value as ProjectQualityMode)}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  >
                    <option value="single_review">Single reviewer sign-off</option>
                    <option value="double_review">Double independent review</option>
                    <option value="multiple_review">Multiple parallel annotations</option>
                    <option value="consensus">Automated/lead consensus agreement</option>
                    <option value="escalation">Escalation review tier</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    QA Audit Sampling Rate (%)
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={samplingPercentage}
                    onChange={(e) =>
                      setSamplingPercentage(Math.min(100, Math.max(5, Number(e.target.value) || 25)))
                    }
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm font-mono-data text-[#192448]"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">
                  Rubric Scoring Dimensions (comma-separated)
                </span>
                <input
                  type="text"
                  value={rubricCriteriaText}
                  onChange={(e) => setRubricCriteriaText(e.target.value)}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>
            </div>
          )}

          {step === 10 && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570] leading-relaxed">
                Submitted projects enter OppSift operations review (`submitted` status) before contributor matching opens. Contributors are protected by transparent time tracking rules and no hidden monitoring.
              </div>
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#192448]">
                <input
                  type="checkbox"
                  checked={confidentialityAgreed}
                  onChange={(e) => setConfidentialityAgreed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm all datasets and prompts attached to this workflow comply with privacy and PII redaction standards.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#192448]">
                <input
                  type="checkbox"
                  checked={ipTermsAgreed}
                  onChange={(e) => setIpTermsAgreed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I accept OppSift (Orvantis Group LLC) project governance and deliverable intellectual property terms.
                </span>
              </label>
            </div>
          )}

          {step === 11 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2 text-xs text-[#4C5570]">
                <div><strong className="text-[#192448]">Title:</strong> {title || 'Untitled Project'}</div>
                <div><strong className="text-[#192448]">Workflow:</strong> {workflowType}</div>
                <div><strong className="text-[#192448]">Domains:</strong> {domains.join(', ')}</div>
                <div><strong className="text-[#192448]">QA Mode:</strong> {qualityMode.replace(/_/g, ' ')} ({samplingPercentage}% sampling)</div>
                <div>
                  <strong className="text-[#192448]">Budget Estimate:</strong>{' '}
                  {calculatedCap !== null ? `${currency} ${calculatedCap.toLocaleString()}` : 'Not specified'}
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  size="md"
                  loading={submitting}
                  onClick={() => handleSaveOrSubmit('draft')}
                >
                  Save as Draft
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  loading={submitting}
                  onClick={() => handleSaveOrSubmit('submit')}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Submit Project for Review
                </Button>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#ECECF5] flex items-center justify-between">
            <Button
              variant="secondary"
              size="sm"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Previous
            </Button>
            {step < 11 && (
              <Button variant="primary" size="sm" onClick={() => setStep((s) => Math.min(11, s + 1))}>
                Continue
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </section>
      </div>
    </CompanyShell>
  );
}
