import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  FileAudio,
  Film,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  Play,
  RotateCcw,
  Sparkles,
  Tag,
  UserCheck,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { Button, LinkButton } from '../components/buttons/Button';
import { PageLayout } from '../components/layout/PageLayout';

type TourTab = 'overview' | 'contributor' | 'company' | 'assessment' | 'quality';

const TOUR_TABS: Array<{ id: TourTab; label: string; to: string }> = [
  { id: 'overview', label: 'Tour Overview', to: '/product-tour' },
  { id: 'contributor', label: 'Demo A: Contributor', to: '/product-tour/contributor' },
  { id: 'company', label: 'Demo B: Company', to: '/product-tour/company' },
  { id: 'assessment', label: 'Demo C: AI Evaluation', to: '/product-tour/assessment' },
  { id: 'quality', label: 'Demo D: Annotation', to: '/product-tour/quality' },
];

const CONTRIBUTOR_DEMO_STAGES = [
  {
    step: '01',
    title: 'Build Professional Profile',
    summary: 'Contributors declare degrees, work history, primary languages, and timezones.',
    panelTitle: 'Profile & Eligibility Record (Sample)',
    fields: [
      ['Declared Expertise', 'Distributed Systems, TypeScript, Technical Writing'],
      ['Primary Languages', 'English (Native), Spanish (Professional)'],
      ['Location Verification', 'Country eligibility checked against project rules'],
    ],
  },
  {
    step: '02',
    title: 'Select Domain Skills',
    summary: 'Skills Passport differentiates self-declared tags from assessment-verified proof.',
    panelTitle: 'Skills Passport Tiers (Sample)',
    fields: [
      ['Code Review & Debugging', 'Assessment-tested tier'],
      ['API Documentation Critique', 'Self-declared tier'],
      ['Bilingual Technical Translation', 'Pending assessment'],
    ],
  },
  {
    step: '03',
    title: 'Take Structured Assessment',
    summary: 'Multi-format prompts test rubric comprehension, factual verification, and reasoning.',
    panelTitle: 'Qualification Workspace (Sample)',
    fields: [
      ['Formats Covered', 'Comparison, Fact-Checking, Code Inspection, Rewriting'],
      ['Draft Preservation', 'Local draft autosave during active assessment window'],
      ['Scoring Integrity', 'Evaluated against hidden rubric criteria'],
    ],
  },
  {
    step: '04',
    title: 'Review Qualification Status',
    summary: 'Clear outcome states explain eligibility without promising guaranteed work volume.',
    panelTitle: 'Qualification Outcome (Sample)',
    fields: [
      ['Assessment Status', 'Passed calibration threshold'],
      ['Project Access', 'Eligible for matching AI Response Evaluation batches'],
      ['Retake Policy', 'Defined transparently per assessment specification'],
    ],
  },
  {
    step: '05',
    title: 'Discover & Accept Project',
    summary: 'Contributors inspect compensation models, hourly vs task rules, and timelines upfront.',
    panelTitle: 'Project Brief & Compensation Disclosure',
    fields: [
      ['Compensation Structure', 'Pre-disclosed hourly or fixed task rate'],
      ['Guidelines', 'Training module and acceptance checklist provided prior to launch'],
      ['Consent & Terms', 'Explicit opt-in per project engagement'],
    ],
  },
  {
    step: '06',
    title: 'Complete Structured Tasks',
    summary: 'Work happens inside a distraction-free workspace with visible rubric criteria.',
    panelTitle: 'Task Execution View (Sample)',
    fields: [
      ['Session Control', 'Manual Start / Pause / End session tracking'],
      ['Privacy Standard', 'Zero hidden webcam, microphone, or background screen capture'],
      ['Guidance Access', 'Inline rubric reference available while drafting'],
    ],
  },
  {
    step: '07',
    title: 'Human Quality Review',
    summary: 'Independent reviewers verify rubric adherence and provide actionable revision notes.',
    panelTitle: 'Quality Review Checkpoints',
    fields: [
      ['Reviewer Separation', 'Contributors cannot self-approve submissions'],
      ['Status Clarity', 'Submitted, Under Review, Revision Requested, Approved'],
      ['Escalation', 'Structured appeals path available for disputed rejections'],
    ],
  },
  {
    step: '08',
    title: 'Transparent Earnings Ledger',
    summary: 'Approved work transitions clearly from Estimated to Approved and Payable states.',
    panelTitle: 'Earnings & Payout Clarity (Illustration Only)',
    fields: [
      ['Ledger States', 'Estimated -> Submitted -> Under Review -> Approved -> Payable'],
      ['Calculation Basis', 'Approved active time (hourly) or accepted deliverables (task)'],
      ['Export Support', 'Printable & CSV statement exports per period'],
    ],
  },
];

const COMPANY_DEMO_STAGES = [
  {
    step: '01',
    title: 'Create AI Training Project',
    summary: 'Select from 19 workflows including RLHF ranking, SFT authoring, and coding benchmarks.',
  },
  {
    step: '02',
    title: 'Define Expertise & Geography',
    summary: 'Specify required technical skills, language fluency, and compliant regional eligibility.',
  },
  {
    step: '03',
    title: 'Configure Quality Rubric',
    summary: 'Lock accuracy, instruction adherence, safety, and tone dimensions before task release.',
  },
  {
    step: '04',
    title: 'Criteria-Based Talent Matching',
    summary: 'Review candidates matched transparently by verified credentials and domain overlap.',
  },
  {
    step: '05',
    title: 'Calibration & QA Sampling',
    summary: 'Assign single-reviewer or dual-consensus human verification rules.',
  },
  {
    step: '06',
    title: 'Inspect Submissions & Revisions',
    summary: 'Approve clean annotations or issue structured revision feedback in one queue.',
  },
  {
    step: '07',
    title: 'Structured Dataset Delivery',
    summary: 'Export approved JSONL/CSV deliverables paired with complete audit logs.',
  },
];

function ProductTourHeader({ activeTab }: { activeTab: TourTab }) {
  return (
    <section className="oppsift-ambient-hero pt-12 pb-8 border-b border-[#ECECF5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-3xl space-y-2.5">
            <p className="text-xs font-semibold text-[#3B63F5]">
              Interactive Product Demonstration Centre
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#192448] text-balance">
              Experience OppSift workflows hands-on
            </h1>
            <p className="text-sm sm:text-[15px] text-[#737B91] leading-relaxed">
              Explore contributor journeys, enterprise project scoping, side-by-side AI output
              evaluation, and multimodal annotation directly in your browser.
            </p>
          </div>
          <div className="text-xs text-[#475577] bg-white border border-[#ECECF5] rounded-xl px-4 py-2.5 max-w-sm">
            <span className="font-semibold text-[#192448]">Product Demonstration Notice:</span>{' '}
            All prompts, scores, and sample records here are non-live demonstrations — not paid
            assignments or client customer data.
          </div>
        </div>

        <nav
          aria-label="Product tour sections"
          className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5] w-fit"
        >
          {TOUR_TABS.map((t) => (
            <NavLink
              key={t.id}
              to={t.to}
              end={t.to === '/product-tour'}
              className={({ isActive }) =>
                `px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive || activeTab === t.id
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
    </section>
  );
}

function ContributorJourneyDemo() {
  const [stageIdx, setStageIdx] = useState(0);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([
    'TypeScript Review',
    'Reasoning Rubric Evaluation',
  ]);
  const current = CONTRIBUTOR_DEMO_STAGES[stageIdx];

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill],
    );
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-2">
          {CONTRIBUTOR_DEMO_STAGES.map((stage, idx) => (
            <button
              key={stage.step}
              type="button"
              onClick={() => setStageIdx(idx)}
              className={`w-full text-left rounded-2xl border px-4 py-3.5 transition-all cursor-pointer flex items-start gap-3 ${
                idx === stageIdx
                  ? 'bg-white border-[#3B63F5] shadow-[0_8px_24px_-12px_rgba(59,99,245,0.22)]'
                  : 'bg-[#F8F8FF]/80 border-[#ECECF5] hover:bg-white'
              }`}
            >
              <span className="font-mono-data text-xs font-bold text-[#3B63F5] mt-0.5 shrink-0">
                {stage.step}
              </span>
              <div>
                <div className="text-sm font-bold text-[#192448]">{stage.title}</div>
                <div className="text-xs text-[#737B91] mt-0.5">{stage.summary}</div>
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-7 rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-[#ECECF5] pb-4">
            <div>
              <p className="text-xs font-semibold text-[#7143EC]">
                Demo A · Stage {current.step} of 08
              </p>
              <h2 className="font-display text-2xl font-bold text-[#192448] mt-0.5">
                {current.panelTitle}
              </h2>
            </div>
            <span className="text-xs text-[#737B91] font-mono-data">Non-live Demo</span>
          </div>

          <div className="space-y-3">
            {current.fields.map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span className="text-xs font-medium text-[#737B91]">{label}</span>
                <span className="text-sm font-semibold text-[#192448]">{value}</span>
              </div>
            ))}
          </div>

          {/* Interactive skill toggle demonstration */}
          <div className="border-t border-[#ECECF5] pt-5 space-y-3">
            <div className="text-xs font-semibold text-[#192448]">
              Interactive Sample: Toggle Expertise Tags in Your Demonstration Profile
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                'TypeScript Review',
                'Reasoning Rubric Evaluation',
                'Medical Terminology',
                'Multilingual Localization',
                'Quantitative Proof Checking',
              ].map((skill) => {
                const active = selectedSkills.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(skill)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3B63F5] text-white border-[#3B63F5]'
                        : 'bg-white text-[#475577] border-[#ECECF5] hover:border-[#3B63F5]/40'
                    }`}
                  >
                    {active ? 'Selected: ' : '+ '}
                    {skill}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#737B91]">
              Currently selected tags ({selectedSkills.length}): {selectedSkills.join(', ') || 'None'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={stageIdx === 0}
                onClick={() => setStageIdx((i) => Math.max(0, i - 1))}
              >
                Previous Stage
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={stageIdx === CONTRIBUTOR_DEMO_STAGES.length - 1}
                onClick={() =>
                  setStageIdx((i) => Math.min(CONTRIBUTOR_DEMO_STAGES.length - 1, i + 1))
                }
              >
                Next Stage
              </Button>
            </div>
            <LinkButton to="/product-tour/assessment" variant="ghost" size="sm">
              Try AI Evaluation Workbench
              <ArrowRight className="w-4 h-4" />
            </LinkButton>
          </div>
        </div>
      </div>
    </div>
  );
}

function CompanyJourneyDemo() {
  const [workflowType, setWorkflowType] = useState<'RLHF Preference' | 'Coding Verification' | 'Domain Fact-Check'>('RLHF Preference');
  const [qaMode, setQaMode] = useState<'Single Reviewer' | 'Dual Consensus'>('Dual Consensus');
  const [requiredSkill, setRequiredSkill] = useState('Python & Systems Engineering');

  const rubricDimensions =
    workflowType === 'Coding Verification'
      ? ['Execution Correctness', 'Edge-Case Handling', 'Security Hygiene', 'Explanation Clarity']
      : workflowType === 'Domain Fact-Check'
        ? ['Primary-Source Grounding', 'Citation Accuracy', 'Completeness', 'Neutral Tone']
        : ['Instruction Following', 'Truthfulness', 'Completeness', 'Safety & Harmlessness'];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 rounded-3xl bg-white border border-[#ECECF5] p-6 space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#3B63F5]">Demo B · Interactive Company Configurator</p>
          <h2 className="font-display text-xl font-bold text-[#192448] mt-1">
            Configure a Sample AI Training Project
          </h2>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#192448] mb-1.5">
              1. Workflow Type
            </label>
            <div className="grid grid-cols-1 gap-2">
              {(['RLHF Preference', 'Coding Verification', 'Domain Fact-Check'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setWorkflowType(type)}
                  className={`text-left px-3.5 py-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                    workflowType === type
                      ? 'bg-[#F0EBFF] border-[#7143EC] text-[#192448]'
                      : 'bg-[#F8F8FF] border-[#ECECF5] text-[#475577]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="demo-skill-select"
              className="block text-xs font-semibold text-[#192448] mb-1.5"
            >
              2. Target Contributor Expertise
            </label>
            <select
              id="demo-skill-select"
              value={requiredSkill}
              onChange={(e) => setRequiredSkill(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#ECECF5] bg-white text-sm text-[#192448]"
            >
              <option>Python &amp; Systems Engineering</option>
              <option>Quantitative Mathematics &amp; Logic</option>
              <option>Biomedical Literature Review</option>
              <option>Bilingual French-English Evaluation</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#192448] mb-1.5">
              3. Quality Assurance Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['Single Reviewer', 'Dual Consensus'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setQaMode(mode)}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                    qaMode === mode
                      ? 'bg-[#3B63F5] border-[#3B63F5] text-white'
                      : 'bg-white border-[#ECECF5] text-[#475577]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 space-y-5">
        <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECECF5] pb-4">
            <div>
              <p className="text-xs font-semibold text-[#7143EC]">Generated Demonstration Scope</p>
              <h3 className="font-display text-xl font-bold text-[#192448]">
                {workflowType} — {requiredSkill}
              </h3>
            </div>
            <span className="text-xs font-mono-data text-[#3B63F5]">{qaMode}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {rubricDimensions.map((dim, i) => (
              <div
                key={dim}
                className="rounded-xl bg-white border border-[#ECECF5] p-3.5 flex items-center gap-3"
              >
                <span className="font-mono-data text-xs font-bold text-[#3B63F5]">
                  0{i + 1}
                </span>
                <span className="text-xs font-semibold text-[#192448]">{dim}</span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-2.5">
            <div className="text-xs font-bold text-[#192448]">
              Company Workflow Stages (7 Steps)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#475577]">
              {COMPANY_DEMO_STAGES.map((s) => (
                <div key={s.step} className="flex items-start gap-2">
                  <span className="font-mono-data text-[#7143EC] font-semibold">{s.step}</span>
                  <span>
                    <strong className="text-[#192448]">{s.title}:</strong> {s.summary}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <LinkButton to="/request-pilot" variant="primary" size="md">
              Request a Managed Pilot
            </LinkButton>
            <LinkButton to="/solutions" variant="secondary" size="md">
              Explore Enterprise Solutions
            </LinkButton>
          </div>
        </div>
      </div>
    </div>
  );
}

const RUBRIC_CRITERIA = [
  { id: 'instruction', label: 'Instruction Following' },
  { id: 'accuracy', label: 'Factual & Technical Accuracy' },
  { id: 'completeness', label: 'Completeness' },
  { id: 'clarity', label: 'Clarity & Structure' },
  { id: 'relevance', label: 'Practical Relevance' },
] as const;

function AiEvaluationWorkspaceDemo() {
  const [scoresA, setScoresA] = useState<Record<string, number>>({
    instruction: 5,
    accuracy: 5,
    completeness: 4,
    clarity: 5,
    relevance: 5,
  });
  const [scoresB, setScoresB] = useState<Record<string, number>>({
    instruction: 3,
    accuracy: 2,
    completeness: 2,
    clarity: 4,
    relevance: 3,
  });
  const [preference, setPreference] = useState<
    'a_much_better' | 'a_better' | 'tie' | 'b_better'
  >('a_much_better');
  const [justification, setJustification] = useState(
    'Response A correctly explains that HTTP PUT and DELETE are idempotent in standard semantics while POST requires an explicit Idempotency-Key header and atomic server state storage. Response B incorrectly claims every GET/POST retry is automatically safe without deduplication.',
  );
  const [submitted, setSubmitted] = useState(false);

  const avgA =
    Object.values(scoresA).reduce((sum, v) => sum + v, 0) / RUBRIC_CRITERIA.length;
  const avgB =
    Object.values(scoresB).reduce((sum, v) => sum + v, 0) / RUBRIC_CRITERIA.length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (justification.trim().length < 25) return;
    setSubmitted(true);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#3B63F5]">
            Demo C · Interactive AI Evaluation Workbench (Non-Payable Demonstration)
          </p>
          <h2 className="font-display text-lg font-bold text-[#192448] mt-0.5">
            Prompt: Explain how a payment API safely handles duplicate retry requests using idempotency keys.
          </h2>
        </div>
        {submitted && (
          <Button variant="secondary" size="sm" onClick={() => setSubmitted(false)}>
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Score
          </Button>
        )}
      </div>

      {/* Side-by-Side Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#ECECF5] pb-3">
            <h3 className="font-display text-base font-bold text-[#192448]">Model Output A</h3>
            <span className="font-mono-data text-xs text-[#3B63F5]">
              Avg Rating: {avgA.toFixed(1)} / 5.0
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#475577]">
            To safely handle network retries on a non-idempotent POST endpoint, the client
            generates a unique UUID as an <code className="font-mono-data text-xs bg-[#F8F8FF] px-1.5 py-0.5 rounded">Idempotency-Key</code> header.
            The server validates the key inside a database transaction: if unseen, it executes the
            charge and stores both the key and serialized response; if seen with matching parameters,
            it returns the cached outcome instead of executing a second charge. Sending different
            payloads under the same key should fail with <code className="font-mono-data text-xs bg-[#F8F8FF] px-1.5 py-0.5 rounded">422 Unprocessable Entity</code>.
          </p>
          <div className="border-t border-[#ECECF5] pt-4 space-y-2.5">
            {RUBRIC_CRITERIA.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#475577]">{c.label}</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setScoresA((s) => ({ ...s, [c.id]: score }))}
                      className={`w-7 h-7 rounded-lg font-mono-data text-xs font-semibold cursor-pointer transition-colors ${
                        scoresA[c.id] === score
                          ? 'bg-[#3B63F5] text-white'
                          : 'bg-[#F8F8FF] text-[#737B91] hover:text-[#192448]'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#ECECF5] pb-3">
            <h3 className="font-display text-base font-bold text-[#192448]">Model Output B</h3>
            <span className="font-mono-data text-xs text-[#7143EC]">
              Avg Rating: {avgB.toFixed(1)} / 5.0
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#475577]">
            Idempotency guarantees your HTTP server always responds quickly without errors. Every
            modern browser and REST server automatically detects duplicate payment POST requests and
            cancels extra submissions in the background, so developers only need to return HTTP 200
            OK after receiving the payload and avoid database locks.
          </p>
          <div className="border-t border-[#ECECF5] pt-4 space-y-2.5">
            {RUBRIC_CRITERIA.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#475577]">{c.label}</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setScoresB((s) => ({ ...s, [c.id]: score }))}
                      className={`w-7 h-7 rounded-lg font-mono-data text-xs font-semibold cursor-pointer transition-colors ${
                        scoresB[c.id] === score
                          ? 'bg-[#7143EC] text-white'
                          : 'bg-[#F8F8FF] text-[#737B91] hover:text-[#192448]'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Evaluation Decision & Justification Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-5"
      >
        <div className="space-y-2">
          <label className="block text-sm font-bold text-[#192448]">
            Overall Preference Selection
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            {(
              [
                ['a_much_better', 'Response A Significantly Better'],
                ['a_better', 'Response A Slightly Better'],
                ['tie', 'Equivalent / Tie'],
                ['b_better', 'Response B Better'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setPreference(val)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  preference === val
                    ? 'oppsift-primary-gradient text-white border-transparent'
                    : 'bg-[#F8F8FF] border-[#ECECF5] text-[#475577] hover:text-[#192448]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="eval-justification" className="block text-sm font-bold text-[#192448]">
            Written Rubric Justification (minimum 25 characters)
          </label>
          <textarea
            id="eval-justification"
            rows={4}
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
            className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF]/50 px-4 py-3 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />
        </div>

        {submitted ? (
          <div className="rounded-2xl bg-[#F0EBFF]/70 border border-[#7143EC]/30 p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#192448]">
              <CheckCircle2 className="w-5 h-5 text-[#3B63F5]" />
              <span>Demonstration Evaluation Recorded (Preview Session Only)</span>
            </div>
            <p className="text-xs text-[#475577] leading-relaxed">
              Rubric summary captured: Model A average {avgA.toFixed(1)}/5 vs Model B{' '}
              {avgB.toFixed(1)}/5. In a live OppSift assessment or evaluation task, an independent
              reviewer checks factual accuracy grounding and justification specificity before
              approving submission quality.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-[#737B91]">
              Interactive demonstration only — does not store personal data or issue qualification.
            </p>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={justification.trim().length < 25}
            >
              Submit Example Evaluation
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}

function MultimodalAnnotationDemo() {
  const [modality, setModality] = useState<'classification' | 'region' | 'text' | 'audio' | 'video'>(
    'region',
  );
  const [imageLabel, setImageLabel] = useState('Bar & Line Telemetry Chart');
  const [regions, setRegions] = useState<Array<{ id: string; label: string; x: number; y: number }>>([
    { id: 'reg-1', label: 'Axis Title', x: 18, y: 16 },
    { id: 'reg-2', label: 'Data Series', x: 46, y: 44 },
  ]);
  const [taggedTokens, setTaggedTokens] = useState<Record<number, string>>({
    1: 'Domain Term',
    4: 'Metric / Unit',
  });
  const [audioPlayhead, setAudioPlayhead] = useState(42);
  const [audioSpeaker, setAudioSpeaker] = useState('Speaker 01 — Technical Reviewer');
  const [videoTime, setVideoTime] = useState(19);
  const [videoMarkers, setVideoMarkers] = useState<Array<{ sec: number; label: string }>>([
    { sec: 4, label: 'Prompt setup shown' },
    { sec: 19, label: 'Rubric score verified' },
  ]);

  const SAMPLE_WORDS = [
    'Evaluating',
    'latency-critical',
    'inference',
    'under',
    '95ms',
    'requires',
    'structured',
    'human',
    'verification.',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['region', 'Image Region Marking', MousePointerClick],
            ['classification', 'Image Classification', ImageIcon],
            ['text', 'Text Span Annotation', Tag],
            ['audio', 'Audio Transcription', FileAudio],
            ['video', 'Video Timestamps', Film],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setModality(id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              modality === id
                ? 'oppsift-primary-gradient text-white border-transparent'
                : 'bg-white border-[#ECECF5] text-[#475577] hover:text-[#192448]'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-5">
        {modality === 'classification' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 flex items-center justify-center">
              <svg viewBox="0 0 320 180" className="w-full max-w-sm" aria-label="Sample technical chart">
                <rect x="0" y="0" width="320" height="180" rx="12" fill="#FFFFFF" />
                <line x1="40" y1="140" x2="290" y2="140" stroke="#ECECF5" strokeWidth="2" />
                <line x1="40" y1="30" x2="40" y2="140" stroke="#ECECF5" strokeWidth="2" />
                <rect x="65" y="92" width="28" height="48" rx="4" fill="#3B63F5" />
                <rect x="115" y="68" width="28" height="72" rx="4" fill="#7143EC" />
                <rect x="165" y="54" width="28" height="86" rx="4" fill="#A64EDB" />
                <rect x="215" y="42" width="28" height="98" rx="4" fill="#3B63F5" />
                <path d="M79 84 L129 60 L179 48 L229 36" stroke="#192448" strokeWidth="2.5" fill="none" />
              </svg>
            </div>
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[#192448]">
                Image Classification Task (Non-Sensitive Sample)
              </h3>
              <p className="text-xs text-[#737B91]">
                Select the canonical category describing the synthetic graphic on the left:
              </p>
              <div className="space-y-2">
                {[
                  'Bar & Line Telemetry Chart',
                  'Architectural Floorplan',
                  'Natural Scene Photograph',
                  'Circuit Schematic Diagram',
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setImageLabel(opt)}
                    className={`w-full text-left px-4 py-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                      imageLabel === opt
                        ? 'bg-[#F0EBFF] border-[#7143EC] text-[#192448]'
                        : 'bg-[#F8F8FF] border-[#ECECF5] text-[#475577]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#3B63F5] font-semibold">
                Selected annotation class: {imageLabel}
              </p>
            </div>
          </div>
        )}

        {modality === 'region' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
                  const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
                  setRegions((prev) => [
                    ...prev.slice(-4),
                    { id: `reg-${Date.now()}`, label: 'Custom Region', x, y },
                  ]);
                }}
                className="relative rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 h-64 cursor-crosshair overflow-hidden select-none"
              >
                <div className="text-xs text-[#737B91] mb-2">
                  Click anywhere inside canvas to place an illustrative region box:
                </div>
                <div className="h-44 rounded-xl bg-white border border-[#ECECF5] p-4 space-y-2">
                  <div className="h-4 w-40 rounded bg-[#ECECF5]" />
                  <div className="h-24 w-full rounded bg-[#F8F8FF] border border-dashed border-[#3B63F5]/30" />
                </div>
                {regions.map((r) => (
                  <div
                    key={r.id}
                    style={{ left: `${Math.min(72, r.x)}%`, top: `${Math.min(72, r.y)}%` }}
                    className="absolute w-24 h-12 border-2 border-[#3B63F5] bg-[#3B63F5]/10 rounded-lg pointer-events-none flex items-start justify-start p-1"
                  >
                    <span className="text-[10px] font-semibold bg-[#3B63F5] text-white px-1 rounded">
                      {r.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="lg:col-span-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#192448]">
                Active Region Markers ({regions.length})
              </h3>
              <div className="space-y-2">
                {regions.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#192448]">{r.label}</span>
                    <span className="font-mono-data text-[#737B91]">
                      x:{r.x}% y:{r.y}%
                    </span>
                  </div>
                ))}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRegions([{ id: 'reg-1', label: 'Axis Title', x: 18, y: 16 }])}
              >
                Reset Regions
              </Button>
            </div>
          </div>
        )}

        {modality === 'text' && (
          <div className="space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Text Entity &amp; Factuality Tagging
            </h3>
            <p className="text-xs text-[#737B91]">
              Click any token below to cycle span annotations (`Domain Term` -&gt; `Metric / Unit` -&gt; `Clear`):
            </p>
            <div className="flex flex-wrap gap-2 p-5 rounded-2xl bg-[#F8F8FF] border border-[#ECECF5]">
              {SAMPLE_WORDS.map((word, idx) => {
                const tag = taggedTokens[idx];
                return (
                  <button
                    key={`${word}-${idx}`}
                    type="button"
                    onClick={() =>
                      setTaggedTokens((prev) => {
                        const next = { ...prev };
                        if (!next[idx]) next[idx] = 'Domain Term';
                        else if (next[idx] === 'Domain Term') next[idx] = 'Metric / Unit';
                        else delete next[idx];
                        return next;
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg border text-sm font-medium cursor-pointer transition-colors ${
                      tag === 'Domain Term'
                        ? 'bg-[#3B63F5] text-white border-[#3B63F5]'
                        : tag === 'Metric / Unit'
                          ? 'bg-[#7143EC] text-white border-[#7143EC]'
                          : 'bg-white text-[#192448] border-[#ECECF5]'
                    }`}
                  >
                    {word}
                    {tag ? ` [${tag}]` : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {modality === 'audio' && (
          <div className="space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Audio Transcription &amp; Speaker Diarization Demo
            </h3>
            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-4">
              <div className="flex items-center justify-between text-xs font-mono-data text-[#737B91]">
                <span>00:{String(audioPlayhead).padStart(2, '0')} / 01:00</span>
                <span>{audioSpeaker}</span>
              </div>
              <div className="flex items-end gap-1 h-12">
                {Array.from({ length: 36 }).map((_, i) => (
                  <div
                    key={i}
                    className={`flex-1 rounded-full ${
                      i < Math.round((audioPlayhead / 60) * 36) ? 'bg-[#3B63F5]' : 'bg-[#ECECF5]'
                    }`}
                    style={{ height: `${24 + ((i * 19) % 72)}%` }}
                  />
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={60}
                value={audioPlayhead}
                onChange={(e) => setAudioPlayhead(Number(e.target.value))}
                aria-label="Audio sample timeline"
                className="w-full accent-[#3B63F5]"
              />
              <div className="flex flex-wrap gap-2">
                {[
                  'Speaker 01 — Technical Reviewer',
                  'Speaker 02 — Evaluator',
                  'Non-Speech / Pause',
                ].map((spk) => (
                  <button
                    key={spk}
                    type="button"
                    onClick={() => setAudioSpeaker(spk)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      audioSpeaker === spk
                        ? 'bg-[#3B63F5] text-white border-[#3B63F5]'
                        : 'bg-white text-[#475577] border-[#ECECF5]'
                    }`}
                  >
                    {spk}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {modality === 'video' && (
          <div className="space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Video Event &amp; Timestamp Tagging Demo
            </h3>
            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-4">
              <div className="flex items-center justify-between text-xs font-mono-data text-[#192448]">
                <span>Current Timestamp: 00:{String(videoTime).padStart(2, '0')}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setVideoMarkers((prev) => [
                      ...prev,
                      { sec: videoTime, label: `Event checkpoint @ 00:${String(videoTime).padStart(2, '0')}` },
                    ])
                  }
                >
                  Add Timestamp Marker
                </Button>
              </div>
              <input
                type="range"
                min={0}
                max={59}
                value={videoTime}
                onChange={(e) => setVideoTime(Number(e.target.value))}
                aria-label="Video timestamp scrubber"
                className="w-full accent-[#7143EC]"
              />
              <div className="space-y-2">
                {videoMarkers.map((m, i) => (
                  <div
                    key={`${m.sec}-${i}`}
                    className="flex items-center justify-between rounded-xl bg-white border border-[#ECECF5] px-3.5 py-2 text-xs"
                  >
                    <span className="font-mono-data font-semibold text-[#7143EC]">
                      00:{String(m.sec).padStart(2, '0')}
                    </span>
                    <span className="text-[#192448]">{m.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ProductTourPage({ initialTab = 'overview' }: { initialTab?: TourTab }) {
  return (
    <PageLayout
      title="Interactive Product Tour"
      description="Explore OppSift's interactive contributor journey, enterprise scoping flow, AI evaluation workbench, and multimodal annotation studio without signing in."
    >
      <ProductTourHeader activeTab={initialTab} />

      <section className="py-12 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {initialTab === 'overview' && (
            <div className="space-y-10">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[
                  {
                    icon: UserCheck,
                    title: 'Demo A: Contributor Journey',
                    desc: 'Step through profile creation, expertise tagging, qualification outcomes, session timers, and transparent earnings state transitions.',
                    to: '/product-tour/contributor',
                  },
                  {
                    icon: Building2,
                    title: 'Demo B: Company Scoping Flow',
                    desc: 'Configure an AI project workflow, select domain expertise, choose dual-consensus QA, and inspect matching rubrics.',
                    to: '/product-tour/company',
                  },
                  {
                    icon: Code2,
                    title: 'Demo C: AI Evaluation Workbench',
                    desc: 'Compare two AI outputs side-by-side, score five rubric criteria, and submit a sample justification.',
                    to: '/product-tour/assessment',
                  },
                  {
                    icon: Layers,
                    title: 'Demo D: Multimodal Annotation Studio',
                    desc: 'Test classification, interactive image bounding regions, text entity spans, audio timelines, and video timestamp markers.',
                    to: '/product-tour/quality',
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.to}
                      className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-7 flex flex-col justify-between gap-6"
                    >
                      <div className="space-y-3">
                        <div className="w-11 h-11 rounded-2xl bg-white border border-[#ECECF5] text-[#3B63F5] inline-flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <h2 className="font-display text-2xl font-bold text-[#192448]">
                          {card.title}
                        </h2>
                        <p className="text-sm text-[#737B91] leading-relaxed">{card.desc}</p>
                      </div>
                      <LinkButton to={card.to} variant="primary" size="md" className="w-fit">
                        <Play className="w-4 h-4" />
                        Launch Demonstration
                      </LinkButton>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#7143EC]">
                    <ClipboardCheck className="w-4 h-4" />
                    <span>Looking for Quality &amp; Data Protection Standards?</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#192448]">
                    Inspect OppSift&apos;s Trust and Quality Centre
                  </h3>
                  <p className="text-sm text-[#737B91]">
                    Learn how rubrics, non-self-approval QA, verification separation, and contributor
                    appeals operate.
                  </p>
                </div>
                <LinkButton to="/trust" variant="secondary" size="md" className="shrink-0">
                  Open Trust Centre
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              </div>
            </div>
          )}

          {initialTab === 'contributor' && <ContributorJourneyDemo />}
          {initialTab === 'company' && <CompanyJourneyDemo />}
          {initialTab === 'assessment' && <AiEvaluationWorkspaceDemo />}
          {initialTab === 'quality' && <MultimodalAnnotationDemo />}
        </div>
      </section>
    </PageLayout>
  );
}
