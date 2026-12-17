import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Database,
  Globe2,
  Layers,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { Button, LinkButton } from '../components/buttons/Button';
import {
  SelectField,
  TextareaField,
  TextField,
} from '../components/forms/FormField';
import { PageLayout } from '../components/layout/PageLayout';
import { useToast } from '../hooks/useToast';
import { isValidEmail } from '../lib/security';
import { submitContactEnquiry } from '../services/contactService';

export type SolutionsSectionKey =
  | 'overview'
  | 'ai-training'
  | 'model-evaluation'
  | 'rlhf'
  | 'data-annotation'
  | 'expert-review'
  | 'multimodal-data'
  | 'domain-expertise'
  | 'request-pilot';

const SOLUTIONS_NAV: Array<{ key: SolutionsSectionKey; label: string; to: string }> = [
  { key: 'overview', label: 'All Solutions', to: '/solutions' },
  { key: 'ai-training', label: 'AI Training & SFT', to: '/solutions/ai-training' },
  { key: 'model-evaluation', label: 'Model Evaluation', to: '/solutions/model-evaluation' },
  { key: 'rlhf', label: 'RLHF & Preference', to: '/solutions/rlhf' },
  { key: 'data-annotation', label: 'Data Annotation', to: '/solutions/data-annotation' },
  { key: 'expert-review', label: 'Expert Review', to: '/solutions/expert-review' },
  { key: 'multimodal-data', label: 'Multimodal Data', to: '/solutions/multimodal-data' },
  { key: 'domain-expertise', label: 'Domain Expertise', to: '/solutions/domain-expertise' },
  { key: 'request-pilot', label: 'Request Pilot', to: '/request-pilot' },
];

const ALL_15_CAPABILITIES = [
  { name: 'Supervised Fine-Tuning Data (SFT)', category: 'ai-training', desc: 'Original multi-turn prompts and golden demonstrations authored by domain practitioners.' },
  { name: 'Human Preference Evaluation', category: 'rlhf', desc: 'Pairwise ranking across instruction adherence, tone, factual fidelity, and safety.' },
  { name: 'AI Response Assessment', category: 'model-evaluation', desc: 'Detailed rubric critiques diagnosing hallucinations, reasoning slips, and incomplete answers.' },
  { name: 'Model Benchmarking', category: 'model-evaluation', desc: 'Blind human scoring comparing baseline vs candidate checkpoints across structured slices.' },
  { name: 'Human Feedback & Corrections', category: 'rlhf', desc: 'Direct inline editing transforming flawed model outputs into clean training pairs.' },
  { name: 'Independent Expert Review', category: 'expert-review', desc: 'Dual-reviewer verification workflows enforcing quality gates prior to export.' },
  { name: 'Text Annotation & Grounding', category: 'data-annotation', desc: 'Span classification, NER, claim verification, and citation checking.' },
  { name: 'Image Annotation & Regions', category: 'multimodal-data', desc: 'Classification, bounding boxes, and visual chart/document comprehension checks.' },
  { name: 'Audio Transcription & Diarization', category: 'multimodal-data', desc: 'Speaker attribution, timestamp alignment, and acoustic accuracy review.' },
  { name: 'Video Annotation & Events', category: 'multimodal-data', desc: 'Temporal action tagging and frame-level rubric verification.' },
  { name: 'Coding & Software Evaluations', category: 'domain-expertise', desc: 'Repository debugging, security hygiene reviews, and test-driven prompt validation.' },
  { name: 'STEM & Mathematical Proofs', category: 'domain-expertise', desc: 'Step-by-step symbolic verification across calculus, physics, chemistry, and biology.' },
  { name: 'Multilingual Evaluations', category: 'domain-expertise', desc: 'Native-fluency cultural nuance, localization accuracy, and cross-lingual QA.' },
  { name: 'Finance & Business Expertise', category: 'domain-expertise', desc: 'Corporate accounting analysis, financial modeling critiques, and risk rubrics.' },
  { name: 'Specialist Research Rubrics', category: 'expert-review', desc: 'Custom domain benchmarks crafted for complex enterprise AI deployments.' },
];

export function SolutionsPage({ section = 'overview' }: { section?: SolutionsSectionKey }) {
  const { pushToast } = useToast();
  const [companyName, setCompanyName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [objective, setObjective] = useState('');
  const [dataType, setDataType] = useState('Text / Reasoning Prompts');
  const [domainArea, setDomainArea] = useState('Coding & Software Engineering');
  const [projectSize, setProjectSize] = useState('Pilot Batch (100 – 1,000 items)');
  const [timeline, setTimeline] = useState('2 – 4 weeks');
  const [qualityReq, setQualityReq] = useState('Dual-Reviewer Consensus QA');
  const [budgetRange, setBudgetRange] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmationRef, setConfirmationRef] = useState<string | null>(null);

  const visibleCapabilities =
    section === 'overview' || section === 'request-pilot'
      ? ALL_15_CAPABILITIES
      : ALL_15_CAPABILITIES.filter((c) => c.category === section);

  const handlePilotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (companyName.trim().length < 2 || !isValidEmail(contactEmail) || objective.trim().length < 20) {
      pushToast({
        tone: 'error',
        title: 'Incomplete pilot scoping brief',
        description: 'Please provide organization name, valid email, and at least 20 characters on objectives.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitContactEnquiry({
        fullName: companyName.trim(),
        email: contactEmail.trim(),
        organizationName: companyName.trim(),
        topic: 'enterprise_evaluation',
        country: 'Global / Enterprise Inquiry',
        message: [
          `[MANAGED PILOT BRIEF]`,
          `Data Type: ${dataType}`,
          `Domain: ${domainArea}`,
          `Size: ${projectSize}`,
          `Timeline: ${timeline}`,
          `Quality: ${qualityReq}`,
          budgetRange.trim() ? `Optional Budget Range: ${budgetRange.trim()}` : '',
          `Objective: ${objective.trim()}`,
        ]
          .filter(Boolean)
          .join('\n'),
      });
      setConfirmationRef(res.referenceId);
      pushToast({
        tone: 'success',
        title: 'Pilot scoping brief logged',
        description: `Reference ${res.referenceId}`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Unable to submit inquiry',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageLayout
      title={section === 'request-pilot' ? 'Request Managed AI Pilot' : 'Enterprise AI Solutions'}
      description="Explore OppSift solutions for AI training, SFT data, RLHF preference ranking, coding verification, multimodal annotation, and managed pilot engagements."
    >
      <section className="oppsift-ambient-hero pt-12 pb-8 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold text-[#3B63F5]">
                Enterprise Solutions &amp; Managed AI Pilots
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#192448] text-balance">
                Human intelligence tailored to your AI training pipeline
              </h1>
              <p className="text-sm sm:text-[15px] text-[#737B91] leading-relaxed">
                Engage OppSift through Model A (Managed AI Training Pilots coordinated with our
                operations team) or Model B (Platform-led self-service scoping inside the Company
                Workspace).
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <LinkButton to="/demonstrations" variant="primary" size="md">
                Inspect Sample Deliverables
              </LinkButton>
              <LinkButton to="/product-tour/company" variant="secondary" size="md">
                Preview Company Workspace
              </LinkButton>
            </div>
          </div>

          <nav
            aria-label="Solutions navigation"
            className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5]"
          >
            {SOLUTIONS_NAV.map((item) => (
              <NavLink
                key={item.key}
                to={item.to}
                end={item.to === '/solutions'}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive || section === item.key
                      ? 'oppsift-primary-gradient text-white'
                      : 'text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </section>

      <section className="py-12 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          {section !== 'request-pilot' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-7 space-y-3">
                  <div className="text-xs font-semibold text-[#3B63F5]">Model A · Initial Offering</div>
                  <h2 className="font-display text-2xl font-bold text-[#192448]">
                    Managed AI Training Pilots
                  </h2>
                  <p className="text-sm text-[#737B91] leading-relaxed">
                    Submit a structured project brief. OppSift coordinates domain scoping, rubric
                    calibration, qualified contributor staffing, independent QA review, and
                    structured dataset delivery.
                  </p>
                </div>
                <div className="rounded-3xl bg-white border border-[#ECECF5] p-7 space-y-3">
                  <div className="text-xs font-semibold text-[#7143EC]">Model B · Self-Service</div>
                  <h2 className="font-display text-2xl font-bold text-[#192448]">
                    Platform-Led Project Studio
                  </h2>
                  <p className="text-sm text-[#737B91] leading-relaxed">
                    Create projects directly using OppSift&apos;s 11-step studio, configure custom
                    workflows, invite qualified specialists, and approve submissions internally.
                  </p>
                </div>
              </div>

              <div>
                <h2 className="font-display text-2xl font-bold text-[#192448] mb-6">
                  {section === 'overview'
                    ? 'All 15 AI Training & Evaluation Capabilities'
                    : `Focused Capabilities`}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleCapabilities.map((cap) => (
                    <div
                      key={cap.name}
                      className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#3B63F5]" />
                      <h3 className="font-display text-base font-bold text-[#192448]">{cap.name}</h3>
                      <p className="text-xs leading-relaxed text-[#737B91]">{cap.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Enterprise Pilot Scoping & Commercial Brief Form */}
          <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold text-[#3B63F5]">Enterprise Project Scoping</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#192448]">
                Scope a Managed AI Pilot
              </h2>
              <p className="text-sm text-[#737B91] leading-relaxed">
                Share your model objectives, data modalities, domain requirements, and quality bar.
                OppSift does not invent fixed public pricing or claim guaranteed contributor counts
                prior to scoping review.
              </p>
              <ul className="space-y-2 text-xs text-[#475577] pt-2">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                  <span>Scoping review &amp; rubric design proposal prior to kickoff</span>
                </li>
                <li className="flex items-start gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
                  <span>Single-reviewer or dual-consensus human QA workflows</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-8">
              {confirmationRef ? (
                <div className="py-6 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-[#3B63F5] mx-auto" />
                  <h3 className="font-display text-xl font-bold text-[#192448]">
                    Pilot Scoping Brief Recorded
                  </h3>
                  <p className="text-sm text-[#737B91]">
                    Reference ID: <span className="font-mono-data text-[#192448]">{confirmationRef}</span>
                  </p>
                  <p className="text-xs text-[#737B91] max-w-md mx-auto">
                    Recorded by the application server endpoint for scoping inspection. Production
                    commercial agreements are reviewed separately by Orvantis Group LLC.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setConfirmationRef(null);
                      setObjective('');
                    }}
                  >
                    Submit Another Scope
                  </Button>
                </div>
              ) : (
                <form onSubmit={handlePilotSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <TextField
                      label="Organization Name"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Organization or Lab Name"
                    />
                    <TextField
                      label="Work Email"
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="team@organization.com"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <SelectField
                      label="Primary Data Type"
                      value={dataType}
                      onChange={(e) => setDataType(e.target.value)}
                      options={[
                        { value: 'Text / Reasoning Prompts', label: 'Text / Reasoning Prompts' },
                        { value: 'Code & Repository Tasks', label: 'Code & Repository Tasks' },
                        { value: 'Image / Document Multimodal', label: 'Image / Document Multimodal' },
                        { value: 'Audio / Speech', label: 'Audio / Speech' },
                        { value: 'Video Event Tagging', label: 'Video Event Tagging' },
                      ]}
                    />
                    <SelectField
                      label="Target Domain Expertise"
                      value={domainArea}
                      onChange={(e) => setDomainArea(e.target.value)}
                      options={[
                        { value: 'Coding & Software Engineering', label: 'Coding & Software Engineering' },
                        { value: 'STEM & Quantitative Reasoning', label: 'STEM & Quantitative Reasoning' },
                        { value: 'Multilingual Evaluation', label: 'Multilingual Evaluation' },
                        { value: 'Finance & Business Operations', label: 'Finance & Business Operations' },
                        { value: 'General AI Response Evaluation', label: 'General AI Response Evaluation' },
                      ]}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <SelectField
                      label="Project Size"
                      value={projectSize}
                      onChange={(e) => setProjectSize(e.target.value)}
                      options={[
                        { value: 'Pilot Batch (100 – 1,000 items)', label: 'Pilot (100 – 1,000 items)' },
                        { value: 'Production Batch (1,000 – 10,000)', label: '1,000 – 10,000 items' },
                        { value: 'Ongoing Evaluation Program', label: 'Ongoing Program' },
                      ]}
                    />
                    <SelectField
                      label="Target Timeline"
                      value={timeline}
                      onChange={(e) => setTimeline(e.target.value)}
                      options={[
                        { value: '1 – 2 weeks', label: '1 – 2 weeks' },
                        { value: '2 – 4 weeks', label: '2 – 4 weeks' },
                        { value: '1 – 3 months', label: '1 – 3 months' },
                      ]}
                    />
                    <SelectField
                      label="Quality Assurance Mode"
                      value={qualityReq}
                      onChange={(e) => setQualityReq(e.target.value)}
                      options={[
                        { value: 'Dual-Reviewer Consensus QA', label: 'Dual Consensus QA' },
                        { value: 'Single Reviewer Audit', label: 'Single Reviewer QA' },
                        { value: 'Multi-Stage Escalation', label: 'Multi-Stage Escalation' },
                      ]}
                    />
                  </div>

                  <TextField
                    label="Optional Indicative Budget Range (Only if you wish to share)"
                    value={budgetRange}
                    onChange={(e) => setBudgetRange(e.target.value)}
                    placeholder="Optional — leave blank to receive scoping options"
                  />

                  <TextareaField
                    label="Project Objective & Rubric Summary"
                    required
                    rows={4}
                    value={objective}
                    onChange={(e) => setObjective(e.target.value)}
                    placeholder="Describe your evaluation criteria, deliverable format (JSONL/CSV), language needs, and calibration goals..."
                  />

                  <Button type="submit" loading={submitting} size="lg" className="w-full sm:w-auto">
                    Submit Pilot Scoping Brief
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
