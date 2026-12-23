import React from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  FileCheck2,
  Globe2,
  Scale,
  Shield,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { LinkButton } from '../components/buttons/Button';
import { PageLayout } from '../components/layout/PageLayout';

const CONTRIBUTOR_MODULES = [
  {
    icon: Briefcase,
    title: 'Types of AI Training Work',
    desc: 'Side-by-side response evaluation, rubric scoring, coding inspection, factual verification, multimodal labeling, and bilingual localization.',
  },
  {
    icon: Globe2,
    title: 'Areas of Expertise',
    desc: 'Software engineering, quantitative mathematics, finance, healthcare knowledge, legal reasoning, general writing, and 20+ specialized fields.',
  },
  {
    icon: FileCheck2,
    title: 'Assessment Process',
    desc: 'Purpose-built calibration assessments test comprehension of evaluation rubrics before project access is unlocked.',
  },
  {
    icon: Award,
    title: 'Contributor Portfolio & Skills Passport',
    desc: 'Build a verified digital showcase highlighting education, experience, languages, and assessment-tested credentials.',
  },
  {
    icon: CheckCircle2,
    title: 'Project Qualification',
    desc: 'Dedicated project onboarding teaches task edge cases and acceptance bars prior to production batches.',
  },
  {
    icon: ShieldCheck,
    title: 'Work Expectations',
    desc: 'Human-authored, rubric-grounded submissions completed responsibly within confidential customer project rules.',
  },
  {
    icon: Wallet,
    title: 'Compensation Models',
    desc: 'Listings disclose upfront whether work pays per approved active hour or per accepted task deliverable.',
  },
  {
    icon: Clock,
    title: 'Explicit Time Tracking',
    desc: 'Start, pause, resume, and close hourly sessions manually—with zero covert camera, microphone, or background scraping.',
  },
  {
    icon: Shield,
    title: 'Payment Transparency',
    desc: 'Every hour or submission tracks clearly across Estimated, Under Review, Approved, and Payable ledger stages.',
  },
  {
    icon: UserCheck,
    title: 'Contributor Standards',
    desc: 'Fair attribution, objective evaluation rubrics, and respectful feedback from independent quality reviewers.',
  },
  {
    icon: Scale,
    title: 'Support & Appeals',
    desc: 'Structured dispute and support channels allow contributors to escalate contested rejections or ledger questions.',
  },
];

export function ForContributorsPage() {
  return (
    <PageLayout
      title="For Contributors"
      description="Explore AI training work types, contributor portfolios, assessments, transparent compensation, time tracking, and appeals on OppSift."
    >
      <section className="oppsift-ambient-hero pt-14 pb-16 sm:pt-20 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-semibold text-[#3B63F5]">Global Contributor Destination</p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-[#192448] leading-tight text-balance">
              Turn your domain expertise into{' '}
              <span className="oppsift-gradient-text">meaningful AI contribution</span>
            </h1>
            <p className="text-base sm:text-lg text-[#737B91] leading-relaxed">
              Apply domain reasoning, coding fluency, or multilingual precision to structured AI
              evaluations with upfront rate disclosure and contributor-controlled work tracking.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <LinkButton to="/opportunities" variant="primary" size="md">
                Browse Opportunities Directory
                <ArrowRight className="w-4 h-4" />
              </LinkButton>
              <LinkButton to="/product-tour/contributor" variant="secondary" size="md">
                Interactive Contributor Demo
              </LinkButton>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-4 shadow-[0_20px_50px_-24px_rgba(59,99,245,0.18)]">
            <div className="text-xs font-semibold text-[#7143EC]">Fair Expectations Notice</div>
            <h2 className="font-display text-xl font-bold text-[#192448]">
              Honest representation before you apply
            </h2>
            <ul className="space-y-2.5 text-xs sm:text-sm text-[#475577] leading-relaxed">
              <li>• Active project availability and country eligibility vary by customer demand.</li>
              <li>• Passing an assessment establishes qualification; it does not guarantee fixed monthly earnings.</li>
              <li>• Identity verification is separated from registration and runs on OppSift&apos;s own first-party verification system when required for paid work.</li>
            </ul>
            <LinkButton to="/trust/responsible-work" variant="ghost" size="sm">
              Read Responsible Work Standards
              <ArrowRight className="w-4 h-4" />
            </LinkButton>
          </div>
        </div>
      </section>

      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-3xl font-bold text-[#192448]">
              Everything built into the Contributor Platform
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {CONTRIBUTOR_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#ECECF5] text-[#3B63F5] inline-flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#192448]">{mod.title}</h3>
                  <p className="text-xs leading-relaxed text-[#737B91]">{mod.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-12 rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <h3 className="font-display text-xl font-bold text-[#192448]">
                Ready to inspect available public roles?
              </h3>
              <p className="text-sm text-[#737B91] mt-1">
                Search published opportunities by skill, language, country, and compensation model
                without creating an account first.
              </p>
            </div>
            <LinkButton to="/opportunities" variant="primary" size="md" className="shrink-0">
              Open Opportunities Directory
              <ArrowRight className="w-4 h-4" />
            </LinkButton>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
