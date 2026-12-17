import React, { useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { LinkButton } from '../components/buttons/Button';
import { PageLayout } from '../components/layout/PageLayout';

const CONTRIBUTOR_FLOW = [
  {
    step: '01',
    title: 'Discover Opportunities',
    summary: 'Browse publicly listed AI training and evaluation categories with disclosed rates and eligibility.',
    detail: 'Contributors inspect country availability, required languages, and hourly or task-based compensation structure before registering.',
    actionLabel: 'Browse Public Opportunities',
    actionTo: '/opportunities',
  },
  {
    step: '02',
    title: 'Build a Profile',
    summary: 'Create an OppSift profile detailing degrees, experience, languages, and timezones.',
    detail: 'Your Skills Passport keeps self-declared background distinct from assessment-verified qualifications.',
    actionLabel: 'Preview Portfolio Experience',
    actionTo: '/product-tour/contributor',
  },
  {
    step: '03',
    title: 'Demonstrate Expertise',
    summary: 'Complete structured domain assessments testing rubric reasoning and accuracy.',
    detail: 'Assessments cover comparison ranking, factuality checks, rewriting, and coding review.',
    actionLabel: 'Try AI Evaluation Demo',
    actionTo: '/product-tour/assessment',
  },
  {
    step: '04',
    title: 'Complete Qualification',
    summary: 'Review project-specific instructions and guidelines when invited to matching work.',
    detail: 'Calibration items confirm consistent alignment before paid task batches begin.',
    actionLabel: 'Read Verification Clarity',
    actionTo: '/trust/verification',
  },
  {
    step: '05',
    title: 'Join Relevant Projects',
    summary: 'Opt into eligible projects with explicit rates and transparent working rules.',
    detail: 'Eligibility depends on country compliance, verification status, and active customer demand.',
    actionLabel: 'Contributor Standards',
    actionTo: '/trust/contributor-standards',
  },
  {
    step: '06',
    title: 'Complete Tasks',
    summary: 'Work inside clean, single-focus workspaces with manual Start / Pause session controls.',
    detail: 'OppSift never employs silent webcam, microphone, or hidden screen scraping.',
    actionLabel: 'Responsible Work Rules',
    actionTo: '/trust/responsible-work',
  },
  {
    step: '07',
    title: 'Receive Reviewed Compensation',
    summary: 'Track approvals from Submitted -> Under Review -> Approved -> Payable.',
    detail: 'Contributors retain full ledger visibility and an independent appeals route if a review decision is contested.',
    actionLabel: 'Appeals & Review Policy',
    actionTo: '/trust/appeals',
  },
];

const COMPANY_FLOW = [
  {
    step: '01',
    title: 'Define a Project',
    summary: 'Specify project goals across SFT, RLHF preference, benchmarking, or domain review.',
    detail: 'Start via a Managed Pilot brief with OppSift ops support or configure directly inside the Company Studio.',
    actionLabel: 'Explore AI Solutions',
    actionTo: '/solutions',
  },
  {
    step: '02',
    title: 'Select Requirements',
    summary: 'Choose required skills, languages, domain specializations, and country compliance.',
    detail: 'Align hourly or task-based compensation models transparently with your project budget.',
    actionLabel: 'Preview Company Studio',
    actionTo: '/product-tour/company',
  },
  {
    step: '03',
    title: 'Find Contributors',
    summary: 'Review candidates matched transparently by verified Skills Passport credentials.',
    detail: 'Never rely on opaque black-box scores—inspect real domain and assessment evidence.',
    actionLabel: 'Verification Architecture',
    actionTo: '/trust/verification',
  },
  {
    step: '04',
    title: 'Prepare Tasks',
    summary: 'Publish unambiguous rubrics, reference examples, and calibration prompts.',
    detail: 'Clear upfront guidelines minimize contributor ambiguity and rework cycles.',
    actionLabel: 'Try Annotation Demo',
    actionTo: '/product-tour/quality',
  },
  {
    step: '05',
    title: 'Review Submissions',
    summary: 'Evaluate outputs against explicit rubric dimensions with non-self-approval QA.',
    detail: 'Dual-consensus review options verify delicate coding, safety, or STEM tasks.',
    actionLabel: 'Quality Framework',
    actionTo: '/trust/quality',
  },
  {
    step: '06',
    title: 'Approve Deliverables',
    summary: 'Sign off on clean submissions or return actionable revision notes to contributors.',
    detail: 'Every approval and adjustment creates a clear timestamped audit trail.',
    actionLabel: 'Company Standards',
    actionTo: '/trust/company-standards',
  },
  {
    step: '07',
    title: 'Measure Quality',
    summary: 'Export verified JSONL/CSV datasets alongside pass-rate and inter-reviewer insights.',
    detail: 'Reconcile approved project spend cleanly inside the Company Billing workspace.',
    actionLabel: 'Request Managed Pilot',
    actionTo: '/request-pilot',
  },
];

export function HowItWorksPage() {
  const [selectedContrib, setSelectedContrib] = useState(0);
  const [selectedCompany, setSelectedCompany] = useState(0);

  return (
    <PageLayout
      title="How OppSift Works"
      description="Interactive comparison of OppSift's contributor qualification workflow and company AI data evaluation lifecycle."
    >
      <section className="oppsift-ambient-hero pt-14 pb-16 border-b border-[#ECECF5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
          <p className="text-xs font-semibold text-[#3B63F5]">How OppSift Works</p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-[#192448] text-balance">
            Two connected workflows,{' '}
            <span className="oppsift-gradient-text">one transparent standard</span>
          </h1>
          <p className="text-base sm:text-lg text-[#737B91] max-w-2xl mx-auto">
            Select any milestone below to inspect how OppSift connects verified contributors with
            AI project teams from discovery through reviewed delivery.
          </p>
        </div>
      </section>

      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          {/* Contributor Interactive Timeline */}
          <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#3B63F5] mb-1">Pathway 01</p>
                <h2 className="font-display text-2xl font-bold text-[#192448]">
                  Contributor Journey
                </h2>
                <p className="text-xs text-[#737B91] mt-1">
                  Click any stage to view detailed governance and workflow links.
                </p>
              </div>

              <div className="space-y-2">
                {CONTRIBUTOR_FLOW.map((item, idx) => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setSelectedContrib(idx)}
                    className={`w-full text-left rounded-xl border px-4 py-3 transition-colors cursor-pointer flex items-center gap-3 ${
                      selectedContrib === idx
                        ? 'bg-white border-[#3B63F5] shadow-xs'
                        : 'bg-white/60 border-[#ECECF5] hover:bg-white'
                    }`}
                  >
                    <span className="font-mono-data text-xs font-bold text-[#3B63F5] shrink-0">
                      {item.step}
                    </span>
                    <span className="text-sm font-semibold text-[#192448]">{item.title}</span>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2.5">
                <div className="text-xs font-semibold text-[#3B63F5]">
                  Stage {CONTRIBUTOR_FLOW[selectedContrib].step}: {CONTRIBUTOR_FLOW[selectedContrib].title}
                </div>
                <p className="text-sm text-[#192448] font-medium">
                  {CONTRIBUTOR_FLOW[selectedContrib].summary}
                </p>
                <p className="text-xs text-[#737B91] leading-relaxed">
                  {CONTRIBUTOR_FLOW[selectedContrib].detail}
                </p>
                <div className="pt-1">
                  <LinkButton
                    to={CONTRIBUTOR_FLOW[selectedContrib].actionTo}
                    variant="secondary"
                    size="sm"
                  >
                    {CONTRIBUTOR_FLOW[selectedContrib].actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </LinkButton>
                </div>
              </div>
            </div>

            <LinkButton to="/register/contributor" variant="primary" size="md">
              Join as a Contributor
              <ArrowRight className="w-4 h-4" />
            </LinkButton>
          </div>

          {/* Company Interactive Timeline */}
          <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 shadow-[0_14px_40px_-16px_rgba(25,36,72,0.08)] flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#7143EC] mb-1">Pathway 02</p>
                <h2 className="font-display text-2xl font-bold text-[#192448]">
                  Company Journey
                </h2>
                <p className="text-xs text-[#737B91] mt-1">
                  Click any stage to inspect scoping, QA, and delivery guarantees.
                </p>
              </div>

              <div className="space-y-2">
                {COMPANY_FLOW.map((item, idx) => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setSelectedCompany(idx)}
                    className={`w-full text-left rounded-xl border px-4 py-3 transition-colors cursor-pointer flex items-center gap-3 ${
                      selectedCompany === idx
                        ? 'bg-[#F8F8FF] border-[#7143EC] shadow-xs'
                        : 'bg-[#F8F8FF]/50 border-[#ECECF5] hover:bg-[#F8F8FF]'
                    }`}
                  >
                    <span className="font-mono-data text-xs font-bold text-[#7143EC] shrink-0">
                      {item.step}
                    </span>
                    <span className="text-sm font-semibold text-[#192448]">{item.title}</span>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2.5">
                <div className="text-xs font-semibold text-[#7143EC]">
                  Stage {COMPANY_FLOW[selectedCompany].step}: {COMPANY_FLOW[selectedCompany].title}
                </div>
                <p className="text-sm text-[#192448] font-medium">
                  {COMPANY_FLOW[selectedCompany].summary}
                </p>
                <p className="text-xs text-[#737B91] leading-relaxed">
                  {COMPANY_FLOW[selectedCompany].detail}
                </p>
                <div className="pt-1">
                  <LinkButton
                    to={COMPANY_FLOW[selectedCompany].actionTo}
                    variant="secondary"
                    size="sm"
                  >
                    {COMPANY_FLOW[selectedCompany].actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </LinkButton>
                </div>
              </div>
            </div>

            <LinkButton to="/request-pilot" variant="primary" size="md">
              Request Managed Pilot
              <ArrowRight className="w-4 h-4" />
            </LinkButton>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
