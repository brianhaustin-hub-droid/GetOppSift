import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  Check,
  CheckCircle2,
  CheckSquare,
  Code2,
  Cpu,
  Database,
  FileCheck2,
  FlaskConical,
  Languages,
  Layers,
  Lock,
  MessageSquare,
  PlayCircle,
  Scale,
  ShieldCheck,
  Sigma,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LinkButton } from '../components/buttons/Button';
import { PageLayout } from '../components/layout/PageLayout';
import { OppSiftLogo } from '../components/logos/OppSiftLogo';
import { EcosystemMarquee } from '../components/sections/EcosystemMarquee';
import { FaqAccordion } from '../components/sections/FaqAccordion';
import {
  COMPANY_JOURNEY_STEPS,
  CONTRIBUTOR_JOURNEY_STEPS,
  CapabilityItem,
  PLATFORM_CAPABILITIES,
} from '../data/platformContent';

const CAPABILITY_ICONS: Record<CapabilityItem['iconName'], React.ReactNode> = {
  Layers: <Layers className="w-5 h-5" />,
  CheckSquare: <CheckSquare className="w-5 h-5" />,
  MessageSquare: <MessageSquare className="w-5 h-5" />,
  Sparkles: <Sparkles className="w-5 h-5" />,
  FlaskConical: <FlaskConical className="w-5 h-5" />,
  Code2: <Code2 className="w-5 h-5" />,
  Sigma: <Sigma className="w-5 h-5" />,
  Briefcase: <Briefcase className="w-5 h-5" />,
  Languages: <Languages className="w-5 h-5" />,
  Database: <Database className="w-5 h-5" />,
  ShieldCheck: <ShieldCheck className="w-5 h-5" />,
  UserCheck: <UserCheck className="w-5 h-5" />,
};

const PRODUCT_PREVIEW_MODES = [
  {
    id: 'evaluation',
    label: 'AI Response Evaluation',
    kicker: 'Contributor Demonstration Workspace',
    title: 'Side-by-side response comparison with rubric dimensions',
    summary:
      'Reviewers inspect prompt adherence, factual grounding, completeness, and safety before recording a structured justification.',
    items: [
      'Rubric dimensions: Accuracy, Instruction Following, Clarity, Safety',
      'Mandatory written reasoning prior to rubric lock',
      'Server-side review checkpoints without client-side answer exposure',
    ],
    ctaLabel: 'Try Interactive Evaluation Demo',
    ctaTo: '/product-tour/assessment',
  },
  {
    id: 'studio',
    label: 'Company Project Studio',
    kicker: 'Enterprise Scoping Preview',
    title: '11-step configuration for datasets, rubrics, and QA gates',
    summary:
      'Organizations define domain eligibility, compensation models, calibration sets, and review sampling rules inside a unified workspace.',
    items: [
      '19 AI training workflow types & 20 specialized domain areas',
      'Single-reviewer or dual-consensus quality assurance modes',
      'Transparent cost scoping for hourly or task-based batches',
    ],
    ctaLabel: 'Explore Company Workflow Tour',
    ctaTo: '/product-tour/company',
  },
  {
    id: 'portfolio',
    label: 'Skills Passport & Portfolio',
    kicker: 'Contributor Credential Layer',
    title: 'Separate self-declared background from tested qualification',
    summary:
      'Distinguish identity verification, professional links, rubric assessments, and project eligibility clearly for organizations.',
    items: [
      'Verified domain tags and documented rubric familiarity',
      'Shareable public portfolio links without exposing private email or payouts',
      'Print-ready structured capability overview for matching',
    ],
    ctaLabel: 'Preview Contributor Journey',
    ctaTo: '/product-tour/contributor',
  },
] as const;

export function HomePage() {
  const [heroTab, setHeroTab] = useState<'contributor' | 'company'>('contributor');
  const [activePreviewId, setActivePreviewId] =
    useState<(typeof PRODUCT_PREVIEW_MODES)[number]['id']>('evaluation');
  const [activeJourney, setActiveJourney] = useState<'contributor' | 'company'>('contributor');

  const activePreview =
    PRODUCT_PREVIEW_MODES.find((m) => m.id === activePreviewId) || PRODUCT_PREVIEW_MODES[0];

  const floatingHighlights =
    heroTab === 'contributor'
      ? [
          {
            icon: <BarChart3 className="w-4 h-4 text-white" />,
            iconBg: 'bg-[#3B63F5]',
            title: 'Build Your Portfolio',
            desc: 'Showcase verified skills & expertise',
            offset: 'sm:translate-x-0',
          },
          {
            icon: <Zap className="w-4 h-4 text-white" />,
            iconBg: 'bg-[#7143EC]',
            title: 'Get Matched',
            desc: 'Align with qualified AI projects',
            offset: 'sm:translate-x-3',
          },
          {
            icon: <Award className="w-4 h-4 text-white" />,
            iconBg: 'bg-[#F59E0B]',
            title: 'Earn & Track Work',
            desc: 'Clear rates & approved milestones',
            offset: 'sm:translate-x-5',
          },
        ]
      : [
          {
            icon: <Layers className="w-4 h-4 text-white" />,
            iconBg: 'bg-[#3B63F5]',
            title: 'Define Custom Rubrics',
            desc: 'Structure RLHF & evaluation gates',
            offset: 'sm:translate-x-0',
          },
          {
            icon: <Zap className="w-4 h-4 text-white" />,
            iconBg: 'bg-[#7143EC]',
            title: 'Vetted Matching',
            desc: 'Route tasks by tested domain fit',
            offset: 'sm:translate-x-3',
          },
          {
            icon: <ShieldCheck className="w-4 h-4 text-white" />,
            iconBg: 'bg-[#F59E0B]',
            title: 'Dual-Consensus QA',
            desc: 'Independent review & audit logs',
            offset: 'sm:translate-x-5',
          },
        ];

  return (
    <PageLayout
      structuredData={{
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'OppSift',
        url: window.location.origin,
        description:
          'OppSift connects organizations with skilled human contributors for AI training, model evaluation, expert feedback, and structured data operations.',
      }}
    >
      {/* SECTION A — EYE-CATCHING HERO & DUAL-AUDIENCE PATHWAYS */}
      <section className="oppsift-ambient-hero pt-10 pb-14 sm:pt-14 sm:pb-20 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            {/* Left Column: High-Impact Contrast Typography & Actions */}
            <div className="lg:col-span-6 space-y-6 relative z-10">
              <div className="space-y-4">
                <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#3B63F5]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Global AI Training &amp; Human Intelligence Platform</span>
                </p>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-extrabold leading-[1.06] tracking-tight text-[#192448] text-balance">
                  The Human Intelligence
                  <span className="block oppsift-gradient-text">Layer for Better AI.</span>
                </h1>

                <p className="text-base sm:text-[17px] leading-relaxed text-[#475577] max-w-xl">
                  OppSift connects organizations developing artificial intelligence with skilled
                  contributors to support model evaluation, data annotation, and expert feedback.
                </p>
              </div>

              {/* Clean 3-point capability anchors */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm font-medium text-[#192448]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#7143EC]" />
                  Verified Skill Assessments
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#3B63F5]" />
                  Structured Quality Review
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#A64EDB]" />
                  Professional Portfolios
                </span>
              </div>

              {/* Primary CTA Row mirroring reference visual prominence */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <LinkButton to="/solutions" variant="primary" size="lg">
                  Explore Solutions
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
                <LinkButton to="/opportunities" variant="secondary" size="lg">
                  <PlayCircle className="w-4 h-4 text-[#3B63F5]" />
                  Explore Opportunities
                </LinkButton>
              </div>

              {/* Dual-Sided Compact Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <Link
                  to="/for-companies"
                  className="group rounded-2xl bg-white/90 border border-[#ECECF5] p-4 shadow-[0_10px_26px_-14px_rgba(25,36,72,0.08)] hover:border-[#3B63F5]/45 transition-all flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="text-[11px] font-semibold text-[#3B63F5]">For AI Companies</div>
                    <div className="font-display text-sm font-bold text-[#192448] mt-0.5">
                      Build Better AI With Experts
                    </div>
                    <p className="text-xs text-[#737B91] mt-1 leading-relaxed">
                      Scope evaluation workflows, rubrics &amp; managed pilots.
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#3B63F5] shrink-0 mt-1 group-hover:translate-x-0.5 transition-transform" />
                </Link>

                <Link
                  to="/register/contributor"
                  className="group rounded-2xl bg-[#F8F8FF]/95 border border-[#ECECF5] p-4 shadow-[0_10px_26px_-14px_rgba(25,36,72,0.06)] hover:border-[#7143EC]/45 transition-all flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="text-[11px] font-semibold text-[#7143EC]">For Contributors</div>
                    <div className="font-display text-sm font-bold text-[#192448] mt-0.5">
                      Turn Expertise Into Work
                    </div>
                    <p className="text-xs text-[#737B91] mt-1 leading-relaxed">
                      Demonstrate skills, verify background &amp; apply globally.
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#7143EC] shrink-0 mt-1 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#737B91]">
                <span className="font-medium text-[#192448]">
                  Owned &amp; operated by Orvantis Group LLC
                </span>
                <span aria-hidden="true">·</span>
                <Link
                  to="/product-tour"
                  className="font-semibold text-[#3B63F5] hover:underline underline-offset-4"
                >
                  Launch Interactive Product Tour
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/trust" className="hover:text-[#192448] transition-colors">
                  Trust &amp; Quality Centre
                </Link>
              </div>
            </div>

            {/* Right Column: Sweeping OppSift Ribbon Stage + Workspace Preview + Staggered Floating Cards */}
            <div className="lg:col-span-6 relative flex items-center justify-center">
              {/* Atmospheric blue-violet glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full opacity-35 blur-3xl"
                style={{
                  background:
                    'radial-gradient(circle at 55% 45%, rgba(59,99,245,0.42) 0%, rgba(113,67,236,0.34) 48%, rgba(166,78,219,0.18) 75%, transparent 100%)',
                }}
              />

              {/* Giant signature sweeping gradient ribbon behind focal workspace */}
              <svg
                viewBox="0 0 420 420"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="pointer-events-none absolute -top-8 left-0 sm:left-4 w-[320px] sm:w-[410px] h-auto opacity-85"
              >
                <defs>
                  <linearGradient id="heroRibbonA" x1="40" y1="320" x2="290" y2="40" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#2563EB" />
                    <stop offset="55%" stopColor="#5B4CF5" />
                    <stop offset="100%" stopColor="#8B5CF6" />
                  </linearGradient>
                  <linearGradient id="heroRibbonB" x1="120" y1="380" x2="360" y2="140" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#7143EC" />
                    <stop offset="100%" stopColor="#C048D9" />
                  </linearGradient>
                </defs>
                <path
                  d="M210 38C152 38 106 80 106 132C106 184 152 214 210 232C268 250 314 280 314 332C314 378 272 406 218 406"
                  stroke="url(#heroRibbonA)"
                  strokeWidth="54"
                  strokeLinecap="round"
                  opacity="0.22"
                />
                <path
                  d="M114 204L224 104C254 78 302 82 326 112C350 142 344 188 314 214L204 314C174 340 126 336 102 306"
                  stroke="url(#heroRibbonB)"
                  strokeWidth="44"
                  strokeLinecap="round"
                  opacity="0.28"
                />
              </svg>

              <div className="relative w-full sm:pr-24 py-2">
                {/* Sleek Interactive Studio Frame */}
                <div className="relative rounded-3xl bg-white/95 backdrop-blur-md border border-[#E5E8F5] p-5 sm:p-6 shadow-[0_28px_70px_-20px_rgba(37,99,235,0.25)] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECECF5] pb-3.5">
                    <OppSiftLogo size="sm" />
                    <div className="inline-flex p-1 rounded-xl bg-[#F4F5FC] border border-[#ECECF5]">
                      <button
                        type="button"
                        onClick={() => setHeroTab('contributor')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          heroTab === 'contributor'
                            ? 'bg-white text-[#192448] shadow-xs'
                            : 'text-[#737B91] hover:text-[#192448]'
                        }`}
                      >
                        Contributor
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroTab('company')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          heroTab === 'company'
                            ? 'bg-white text-[#192448] shadow-xs'
                            : 'text-[#737B91] hover:text-[#192448]'
                        }`}
                      >
                        Company
                      </button>
                    </div>
                  </div>

                  {heroTab === 'contributor' ? (
                    <div className="space-y-3.5">
                      <div>
                        <p className="text-[11px] font-semibold text-[#7143EC]">
                          Contributor Studio Preview
                        </p>
                        <h3 className="font-display text-base sm:text-lg font-bold text-[#192448] mt-0.5">
                          Skills Passport, Assessments &amp; Workspace
                        </h3>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        {[
                          { step: '01', title: 'Portfolio', detail: 'Verified profile' },
                          { step: '02', title: 'Assessments', detail: 'Rubric scoring' },
                          { step: '03', title: 'Track Work', detail: 'Approved hours' },
                        ].map((item) => (
                          <div
                            key={item.step}
                            className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-3 space-y-1"
                          >
                            <span className="font-mono-data text-[11px] font-semibold text-[#7143EC]">
                              {item.step}
                            </span>
                            <div className="text-xs font-bold text-[#192448]">{item.title}</div>
                            <div className="text-[11px] text-[#737B91]">{item.detail}</div>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-2xl border border-[#ECECF5] bg-[#FCFCFF] p-3.5 grid grid-cols-2 gap-2 text-xs text-[#475577]">
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#7143EC] shrink-0" />
                          <span>No hidden mic/cam</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#7143EC] shrink-0" />
                          <span>Upfront pay clarity</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#7143EC] shrink-0" />
                          <span>Written QA feedback</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#7143EC] shrink-0" />
                          <span>Appeals channel</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      <div>
                        <p className="text-[11px] font-semibold text-[#3B63F5]">
                          Company Studio Preview
                        </p>
                        <h3 className="font-display text-base sm:text-lg font-bold text-[#192448] mt-0.5">
                          Structured RLHF &amp; Evaluation Pipeline
                        </h3>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        {[
                          { step: '01', title: 'Rubric', detail: 'Safety & accuracy' },
                          { step: '02', title: 'Match', detail: 'Vetted specialists' },
                          { step: '03', title: 'QA Export', detail: 'Audit sign-off' },
                        ].map((item) => (
                          <div
                            key={item.step}
                            className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-3 space-y-1"
                          >
                            <span className="font-mono-data text-[11px] font-semibold text-[#3B63F5]">
                              {item.step}
                            </span>
                            <div className="text-xs font-bold text-[#192448]">{item.title}</div>
                            <div className="text-[11px] text-[#737B91]">{item.detail}</div>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-2xl border border-[#ECECF5] bg-[#FCFCFF] p-3.5 grid grid-cols-2 gap-2 text-xs text-[#475577]">
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#3B63F5] shrink-0" />
                          <span>Calibration checks</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#3B63F5] shrink-0" />
                          <span>Non-self-approval</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#3B63F5] shrink-0" />
                          <span>Country gating</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#3B63F5] shrink-0" />
                          <span>Revision audit logs</span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#ECECF5] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#737B91]">Interactive architecture preview</span>
                    <Link
                      to="/product-tour"
                      className="font-semibold text-[#3B63F5] hover:underline whitespace-nowrap"
                    >
                      Open Product Tour →
                    </Link>
                  </div>
                </div>

                {/* Staggered Floating Cards Matching Attached Design */}
                <div className="mt-4 sm:mt-0 sm:absolute sm:right-0 sm:top-1/2 sm:-translate-y-1/2 grid grid-cols-1 sm:grid-cols-1 gap-3 sm:w-56 z-20">
                  {floatingHighlights.map((card) => (
                    <div
                      key={card.title}
                      className={`rounded-2xl bg-white/95 backdrop-blur-md border border-[#ECECF5] p-3.5 shadow-[0_14px_34px_-10px_rgba(25,36,72,0.16)] flex items-center gap-3 transition-transform ${card.offset}`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl ${card.iconBg} shrink-0 flex items-center justify-center shadow-sm`}
                      >
                        {card.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-bold text-[#192448] truncate">
                          {card.title}
                        </div>
                        <div className="text-[11px] text-[#737B91] leading-snug mt-0.5">
                          {card.desc}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION K EARLY CONTEXT — ECOSYSTEM LOGO STRIP MATCHING BRAND MOCKUP */}
      <EcosystemMarquee />

      {/* SIGNATURE ASYMMETRIC VALUE BAND — WHY CHOOSE OPPSIFT? */}
      <section className="py-14 sm:py-16 bg-white border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-block w-7 h-1 rounded-full oppsift-primary-gradient" />
                <span className="text-xs font-semibold text-[#192448]">Why Choose OppSift?</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#192448] leading-tight text-balance">
                A Smarter, More Connected Platform
              </h2>
              <p className="text-sm leading-relaxed text-[#737B91]">
                Whether you&apos;re a contributor or an AI organization, OppSift unites vetted skill
                assessments, transparent workflows, and structured human quality control.
              </p>
              <div className="pt-1">
                <LinkButton to="/platform" variant="primary" size="md">
                  Learn More
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              </div>
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[
                {
                  icon: <Users className="w-5 h-5 text-[#3B63F5]" />,
                  bg: 'bg-[#EEF2FF]',
                  title: 'Global Opportunities',
                  desc: 'Discover structured AI evaluation, annotation, and domain review roles.',
                },
                {
                  icon: <ShieldCheck className="w-5 h-5 text-[#2563EB]" />,
                  bg: 'bg-[#EFF6FF]',
                  title: 'Trusted & Secure',
                  desc: 'Role isolation, explicit consent rules, and clear verification standards.',
                },
                {
                  icon: <Cpu className="w-5 h-5 text-[#7143EC]" />,
                  bg: 'bg-[#F3EFFF]',
                  title: 'Skill-Aligned Matching',
                  desc: 'Connect projects with contributors tested on matching domain rubrics.',
                },
                {
                  icon: <TrendingUp className="w-5 h-5 text-[#A64EDB]" />,
                  bg: 'bg-[#FAF0FF]',
                  title: 'Transparent Workflows',
                  desc: 'Verify credentials, track approved work, and review QA milestones cleanly.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-5 shadow-[0_12px_30px_-14px_rgba(25,36,72,0.09)] hover:border-[#3B63F5]/35 transition-colors space-y-3"
                >
                  <div
                    className={`w-10 h-10 rounded-xl ${card.bg} inline-flex items-center justify-center`}
                  >
                    {card.icon}
                  </div>
                  <h3 className="font-display text-[15px] font-bold text-[#192448]">
                    {card.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#737B91]">{card.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B — INTERACTIVE PRODUCT PREVIEW */}
      <section className="py-20 bg-[#F8F8FF]/55">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#3B63F5] mb-2">
                Interactive Product Preview
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#192448] text-balance">
                Inspect how workflows operate before signing in
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Product preview workflow"
              className="inline-flex flex-wrap p-1 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] self-start"
            >
              {PRODUCT_PREVIEW_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={activePreviewId === mode.id}
                  onClick={() => setActivePreviewId(mode.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    activePreviewId === mode.id
                      ? 'oppsift-primary-gradient text-white'
                      : 'text-[#737B91] hover:text-[#192448]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs font-semibold text-[#7143EC]">{activePreview.kicker}</p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#192448]">
                {activePreview.title}
              </h3>
              <p className="text-[15px] leading-relaxed text-[#737B91]">
                {activePreview.summary}
              </p>
              <ul className="space-y-2.5 text-sm text-[#192448]">
                {activePreview.items.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 flex flex-wrap gap-3">
                <LinkButton to={activePreview.ctaTo} variant="primary" size="md">
                  {activePreview.ctaLabel}
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
                <LinkButton to="/product-tour/quality" variant="secondary" size="md">
                  Try Annotation Studio Demo
                </LinkButton>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#ECECF5] pb-3 text-xs">
                  <span className="font-semibold text-[#192448]">Demonstration Modules</span>
                  <span className="text-[#737B91]">No sign-in required</span>
                </div>
                <div className="space-y-2.5">
                  {[
                    {
                      title: 'AI Response Comparison',
                      desc: 'Evaluate two outputs across 5 rubric criteria',
                      to: '/product-tour/assessment',
                    },
                    {
                      title: 'Multimodal Annotation Workspace',
                      desc: 'Inspect text tagging, bounding regions, audio & video',
                      to: '/product-tour/quality',
                    },
                    {
                      title: 'Enterprise Scoping Flow',
                      desc: 'Configure workflows, calibration, and QA sampling',
                      to: '/product-tour/company',
                    },
                  ].map((demo) => (
                    <Link
                      key={demo.to}
                      to={demo.to}
                      className="block rounded-xl border border-[#ECECF5] p-3.5 hover:border-[#3B63F5]/40 hover:bg-[#F8F8FF] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#192448]">{demo.title}</span>
                        <ArrowRight className="w-4 h-4 text-[#3B63F5] shrink-0" />
                      </div>
                      <p className="text-xs text-[#737B91] mt-0.5">{demo.desc}</p>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION C — HOW OPPSIFT WORKS */}
      <section className="py-20 oppsift-ambient-band border-y border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#3B63F5] mb-2">How OppSift Works</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#192448] text-balance">
                End-to-end accountability across both sides of the marketplace
              </h2>
            </div>
            <div
              role="tablist"
              aria-label="Select workflow journey"
              className="inline-flex p-1 rounded-xl bg-white border border-[#ECECF5] self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeJourney === 'contributor'}
                onClick={() => setActiveJourney('contributor')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeJourney === 'contributor'
                    ? 'oppsift-primary-gradient text-white'
                    : 'text-[#737B91] hover:text-[#192448]'
                }`}
              >
                Contributor Journey
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeJourney === 'company'}
                onClick={() => setActiveJourney('company')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeJourney === 'company'
                    ? 'oppsift-primary-gradient text-white'
                    : 'text-[#737B91] hover:text-[#192448]'
                }`}
              >
                Company Journey
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {(activeJourney === 'contributor'
              ? CONTRIBUTOR_JOURNEY_STEPS
              : COMPANY_JOURNEY_STEPS
            ).map((step, idx) => (
              <div
                key={step}
                className="rounded-2xl bg-white border border-[#ECECF5] p-5 flex flex-col justify-between gap-4"
              >
                <span className="font-mono-data text-xs font-semibold text-[#3B63F5]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <p className="text-sm font-semibold leading-snug text-[#192448]">{step}</p>
              </div>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-4 text-xs text-[#737B91]">
            <p>
              {activeJourney === 'contributor'
                ? 'Passing a qualification assessment demonstrates rubric alignment; live task placement depends on verification and active project availability.'
                : 'OppSift supports both Managed Pilot coordination and platform self-service project workflows.'}
            </p>
            <Link
              to="/how-it-works"
              className="font-semibold text-[#3B63F5] hover:underline whitespace-nowrap"
            >
              Inspect Interactive Step-by-Step Guide
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION D & E — SOLUTIONS FOR AI COMPANIES + OPPORTUNITIES FOR CONTRIBUTORS */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="rounded-3xl bg-white border border-[#ECECF5] p-7 sm:p-9 space-y-6">
            <div>
              <p className="text-xs font-semibold text-[#3B63F5] mb-1.5">
                Solutions for AI Companies
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#192448]">
                Managed AI pilots or self-service evaluation teams
              </h2>
              <p className="text-sm text-[#737B91] mt-2 leading-relaxed">
                Scope SFT data creation, RLHF human preference evaluation, coding benchmarks,
                and domain expert review with structured quality checkpoints.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#475577]">
              {[
                ['RLHF & Human Preference', '/solutions/rlhf'],
                ['Model Evaluation & Benchmarking', '/solutions/model-evaluation'],
                ['Multimodal Data Annotation', '/solutions/multimodal-data'],
                ['STEM, Coding & Legal Review', '/solutions/domain-expertise'],
              ].map(([label, href]) => (
                <Link
                  key={href}
                  to={href}
                  className="rounded-xl border border-[#ECECF5] px-4 py-3 hover:border-[#3B63F5]/40 hover:bg-[#F8F8FF] flex items-center justify-between gap-2 font-medium text-[#192448] transition-colors"
                >
                  <span>{label}</span>
                  <ArrowRight className="w-4 h-4 text-[#3B63F5] shrink-0" />
                </Link>
              ))}
            </div>
            <div className="pt-2 flex flex-wrap gap-3">
              <LinkButton to="/request-pilot" variant="primary" size="md">
                Request Managed Pilot
              </LinkButton>
              <LinkButton to="/solutions" variant="secondary" size="md">
                View All Solutions
              </LinkButton>
            </div>
          </div>

          <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-7 sm:p-9 space-y-6">
            <div>
              <p className="text-xs font-semibold text-[#7143EC] mb-1.5">
                Opportunities for Contributors
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#192448]">
                Apply specialized skills under clear, transparent rules
              </h2>
              <p className="text-sm text-[#737B91] mt-2 leading-relaxed">
                Explore published AI evaluation roles, complete structured skill assessments,
                and share an OppSift portfolio highlighting verified qualifications.
              </p>
            </div>
            <div className="space-y-2.5 text-sm text-[#192448]">
              {[
                'No upfront account fees or unsolicited hidden surveillance tools',
                'Upfront compensation model disclosure (hourly or per accepted task)',
                'Regional eligibility clarity before investing time in an assessment',
                'Public Skills Passport & shareable Talent Portfolio links',
              ].map((line) => (
                <div key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
            <div className="pt-2 flex flex-wrap gap-3">
              <LinkButton to="/opportunities" variant="primary" size="md">
                Explore Opportunities
              </LinkButton>
              <LinkButton to="/for-contributors" variant="secondary" size="md">
                Contributor Standards
              </LinkButton>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION F — AI TRAINING & EVALUATION CAPABILITIES */}
      <section className="py-20 bg-[#F8F8FF] border-y border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-[#3B63F5] mb-2">
              AI Training &amp; Evaluation Capabilities
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#192448] text-balance">
              Twelve core human-intelligence disciplines
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {PLATFORM_CAPABILITIES.map((cap) => (
              <div
                key={cap.id}
                className="rounded-2xl bg-white border border-[#ECECF5] p-6 hover:border-[#3B63F5]/35 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#3B63F5] inline-flex items-center justify-center mb-4">
                  {CAPABILITY_ICONS[cap.iconName]}
                </div>
                <h3 className="font-display text-lg font-semibold text-[#192448] mb-2">
                  {cap.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#737B91]">{cap.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION G, H & I — QUALIFICATION SEPARATION, QUALITY CONTROL & TRUST */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold text-[#7143EC]">
                Qualification, Quality &amp; Responsible Work
              </p>
              <h2 className="font-display text-3xl font-bold text-[#192448] text-balance">
                Explicit trust boundaries rather than vague guarantees
              </h2>
              <p className="text-sm text-[#737B91] leading-relaxed">
                OppSift never treats profile claims, identity checks, general skill
                assessments, and live project readiness as interchangeable. Every check
                serves a distinct verification role.
              </p>
              <LinkButton to="/trust" variant="secondary" size="md">
                Visit Trust &amp; Quality Centre
                <ArrowRight className="w-4 h-4" />
              </LinkButton>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  icon: ShieldCheck,
                  title: '01. Identity Verification',
                  desc: 'Confirms a real individual behind an account through authorized document checks prior to payable work.',
                },
                {
                  icon: UserCheck,
                  title: '02. Professional Profile Review',
                  desc: 'Consent-driven verification of declared academic, work, or public LinkedIn credentials.',
                },
                {
                  icon: FileCheck2,
                  title: '03. Skill Assessments',
                  desc: 'Evaluates objective writing, coding, reasoning, or comparison ability via structured rubrics.',
                },
                {
                  icon: Scale,
                  title: '04. Project Qualification & QA',
                  desc: 'Project-specific training followed by independent reviewer inspection and structured revision workflows.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2"
                  >
                    <Icon className="w-5 h-5 text-[#3B63F5]" />
                    <h3 className="font-display text-base font-bold text-[#192448]">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#737B91]">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section J — Platform Architecture Pillars */}
          <div className="border-t border-[#ECECF5] pt-14 grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              {
                icon: Lock,
                title: 'Role & Tenant Isolation',
                body: 'Distinct portals for contributors, organizations, and operations administrators.',
              },
              {
                icon: Layers,
                title: 'Structured Rubrics',
                body: 'Multi-criteria scoring dimensions replacing unstructured subjective approvals.',
              },
              {
                icon: CheckSquare,
                title: 'Non-Self-Approval QA',
                body: 'Quality reviewers cannot approve their own submissions or bypass escalation checks.',
              },
              {
                icon: ShieldCheck,
                title: 'Responsible Work Rules',
                body: 'Explicit timer sessions and appeals pathways without hidden webcam/mic tracking.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="space-y-2">
                  <Icon className="w-5 h-5 text-[#7143EC]" />
                  <h3 className="font-display text-sm font-bold text-[#192448]">{feat.title}</h3>
                  <p className="text-xs leading-relaxed text-[#737B91]">{feat.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION L — ABOUT ORVANTIS GROUP LLC */}
      <section className="py-16 bg-[#F8F8FF] border-t border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold text-[#3B63F5]">Corporate Governance</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#192448]">
              OppSift is owned and operated by Orvantis Group LLC.
            </h2>
            <p className="text-sm leading-relaxed text-[#737B91]">
              Orvantis Group LLC oversees platform governance, data stewardship standards,
              enterprise pilot operations, and strategic partnerships supporting global AI
              evaluation infrastructure.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <LinkButton to="/about" variant="secondary" size="md">
              About Orvantis Group LLC
            </LinkButton>
            <LinkButton to="/investors" variant="primary" size="md">
              Investors &amp; Partners
              <ArrowRight className="w-4 h-4" />
            </LinkButton>
          </div>
        </div>
      </section>

      {/* SECTION M — FAQ */}
      <FaqAccordion />

      {/* SECTION N — FINAL DUAL-AUDIENCE CTA */}
      <section className="py-20 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl oppsift-ambient-band border border-[#ECECF5] p-8 sm:p-14 text-center shadow-[0_24px_60px_-24px_rgba(59,99,245,0.18)]">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#192448] mb-4 text-balance">
              Ready to build{' '}
              <span className="oppsift-gradient-text">human-verified AI?</span>
            </h2>
            <p className="text-base text-[#737B91] max-w-xl mx-auto mb-8">
              Explore live interactive workflow demonstrations, request a managed AI pilot, or
              register your domain expertise on OppSift.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3.5">
              <LinkButton to="/solutions" variant="primary" size="lg">
                Explore Solutions
                <ArrowRight className="w-4 h-4" />
              </LinkButton>
              <LinkButton to="/register/contributor" variant="secondary" size="lg">
                Join as a Contributor
              </LinkButton>
              <LinkButton to="/product-tour" variant="ghost" size="lg">
                Interactive Product Tour
              </LinkButton>
            </div>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
