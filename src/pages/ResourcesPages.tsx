import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Search,
  Share2,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { Button, LinkButton } from '../components/buttons/Button';
import { PageLayout } from '../components/layout/PageLayout';
import { FaqAccordion } from '../components/sections/FaqAccordion';
import { useToast } from '../hooks/useToast';

export type ResourcesSectionKey =
  | 'all'
  | 'ai-training'
  | 'contributor-guides'
  | 'company-guides'
  | 'quality'
  | 'faq'
  | 'glossary';

interface ResourceArticle {
  id: string;
  title: string;
  category: Exclude<ResourcesSectionKey, 'all' | 'faq' | 'glossary'>;
  categoryLabel: string;
  attribution: string;
  publishedAt: string;
  updatedAt: string;
  readingTime: string;
  summary: string;
  sections: Array<{ heading: string; body: string }>;
  relatedIds: string[];
}

const ARTICLES: ResourceArticle[] = [
  {
    id: 'what-is-ai-training',
    title: 'What Is AI Training & Why Human Intelligence Matters',
    category: 'ai-training',
    categoryLabel: 'AI Training',
    attribution: 'OppSift Product & Governance Editorial (Orvantis Group LLC)',
    publishedAt: '2026-01-12',
    updatedAt: '2026-03-04',
    readingTime: '4 min read',
    summary:
      'An introduction to supervised fine-tuning, preference modeling, and domain evaluation workflows powering modern AI systems.',
    sections: [
      {
        heading: 'From Pre-Training to Alignment',
        body: 'Foundation models learn statistical language patterns during pre-training, but practical reliability requires post-training calibration through high-quality examples, structured rubrics, and human preference judgment.',
      },
      {
        heading: 'Where Human Subject-Matter Experts Contribute',
        body: 'Software engineers, mathematicians, linguists, and domain reviewers identify subtle factual errors, missing edge cases, or unsafe shortcuts that automated heuristics miss.',
      },
    ],
    relatedIds: ['what-is-rlhf', 'how-human-evaluation-works'],
  },
  {
    id: 'what-is-rlhf',
    title: 'What Is RLHF & Pairwise Preference Ranking?',
    category: 'ai-training',
    categoryLabel: 'AI Training',
    attribution: 'OppSift Product & Governance Editorial (Orvantis Group LLC)',
    publishedAt: '2026-01-20',
    updatedAt: '2026-03-08',
    readingTime: '5 min read',
    summary:
      'How structured pairwise comparison and weighted justification rubrics translate human judgment into cleaner model behavior.',
    sections: [
      {
        heading: 'Beyond Simple Thumbs-Up Ratings',
        body: 'Effective preference evaluation breaks comparisons down across instruction following, factual grounding, completeness, clarity, and safety boundaries.',
      },
      {
        heading: 'Why Written Justification Is Essential',
        body: 'Written rationales expose reviewer assumptions, enable calibration audits, and catch style bias where fluent wording masks factual mistakes.',
      },
    ],
    relatedIds: ['how-human-evaluation-works', 'how-project-quality-is-measured'],
  },
  {
    id: 'what-is-data-annotation',
    title: 'What Is Structured Data Annotation Across Modalities?',
    category: 'ai-training',
    categoryLabel: 'AI Training',
    attribution: 'OppSift Product & Governance Editorial (Orvantis Group LLC)',
    publishedAt: '2026-01-25',
    updatedAt: '2026-03-01',
    readingTime: '4 min read',
    summary:
      'Understanding text span labeling, image bounding regions, audio speaker diarization, and temporal video tagging.',
    sections: [
      {
        heading: 'Consistent Taxonomies Drive Consistency',
        body: 'Clear edge-case instructions prevent label drift when multiple contributors annotate overlapping slices of a multimodal dataset.',
      },
    ],
    relatedIds: ['how-companies-prepare-projects', 'how-project-quality-is-measured'],
  },
  {
    id: 'how-human-evaluation-works',
    title: 'How to Become an AI Evaluator on OppSift',
    category: 'contributor-guides',
    categoryLabel: 'Contributor Guides',
    attribution: 'OppSift Contributor Operations (Orvantis Group LLC)',
    publishedAt: '2026-02-02',
    updatedAt: '2026-03-10',
    readingTime: '5 min read',
    summary:
      'A practical guide covering profile readiness, specialist assessments, Skills Passports, and transparent time tracking.',
    sections: [
      {
        heading: 'Separating Profile Claims From Verified Proof',
        body: 'Declare accurate education, coding languages, or fluency on your profile, then complete rubric assessments to earn assessment-tested verification markers.',
      },
      {
        heading: 'Working With Clear Expectations',
        body: 'Inspect country eligibility and compensation models before opting in. Hourly work relies strictly on explicit Start/Pause session timers.',
      },
    ],
    relatedIds: ['building-contributor-portfolio', 'how-specialist-assessments-work'],
  },
  {
    id: 'building-contributor-portfolio',
    title: 'How Contributors Build Credible AI Portfolios',
    category: 'contributor-guides',
    categoryLabel: 'Contributor Guides',
    attribution: 'OppSift Contributor Operations (Orvantis Group LLC)',
    publishedAt: '2026-02-11',
    updatedAt: '2026-03-14',
    readingTime: '4 min read',
    summary:
      'Structure domain highlights, Skills Passports, and sanitized showcase links without exposing private credentials.',
    sections: [
      {
        heading: 'Shareable Signal Without Sensitive Exposure',
        body: 'Public talent portfolio slugs showcase verified domain capabilities and non-confidential sample summaries while hiding email, identity checks, and payout details.',
      },
    ],
    relatedIds: ['how-human-evaluation-works', 'how-specialist-assessments-work'],
  },
  {
    id: 'how-specialist-assessments-work',
    title: 'How Specialist Assessments & Calibration Work',
    category: 'contributor-guides',
    categoryLabel: 'Contributor Guides',
    attribution: 'OppSift Assessment Architecture (Orvantis Group LLC)',
    publishedAt: '2026-02-18',
    updatedAt: '2026-03-11',
    readingTime: '4 min read',
    summary:
      'Inside multi-format evaluation testing covering written critique, comparison, factuality verification, and code review.',
    sections: [
      {
        heading: 'Merit-Based Rubric Alignment',
        body: 'Assessments focus on judgment precision and guideline adherence rather than speed clicking, protecting fairness for contributors and deliverable rigor for customers.',
      },
    ],
    relatedIds: ['how-project-quality-is-measured'],
  },
  {
    id: 'how-companies-prepare-projects',
    title: 'How Companies Prepare High-Yield AI Training Projects',
    category: 'company-guides',
    categoryLabel: 'Company Guides',
    attribution: 'OppSift Enterprise Solutions (Orvantis Group LLC)',
    publishedAt: '2026-02-14',
    updatedAt: '2026-03-12',
    readingTime: '6 min read',
    summary:
      'Best practices for prompt scoping, calibration sets, clear acceptance rubrics, and choosing between managed pilots or self-service.',
    sections: [
      {
        heading: 'Starting With a Focused Calibration Batch',
        body: 'Piloting 100–300 edge-case items lets engineering teams refine ambiguous instructions before scaling to thousands of annotations.',
      },
    ],
    relatedIds: ['how-project-quality-is-measured', 'responsible-human-data-sourcing'],
  },
  {
    id: 'how-project-quality-is-measured',
    title: 'How Project Quality & Non-Self-Approval Are Measured',
    category: 'quality',
    categoryLabel: 'Quality Standards',
    attribution: 'OppSift Trust & Quality Governance (Orvantis Group LLC)',
    publishedAt: '2026-02-20',
    updatedAt: '2026-03-15',
    readingTime: '5 min read',
    summary:
      'How calibration sets, dual-reviewer consensus, non-self-approval rules, and transparent appeals sustain clean datasets.',
    sections: [
      {
        heading: 'Independent Quality Gates',
        body: 'Separating author execution from reviewer sign-off ensures systematic errors are caught cleanly with constructive revision notes.',
      },
    ],
    relatedIds: ['responsible-human-data-sourcing', 'what-is-rlhf'],
  },
  {
    id: 'responsible-human-data-sourcing',
    title: 'Responsible Human Data Sourcing & Privacy Principles',
    category: 'quality',
    categoryLabel: 'Quality Standards',
    attribution: 'OppSift Trust & Quality Governance (Orvantis Group LLC)',
    publishedAt: '2026-02-26',
    updatedAt: '2026-03-16',
    readingTime: '4 min read',
    summary:
      'Why data minimization, upfront rate clarity, and zero covert monitoring are core to sustainable human-in-the-loop AI operations.',
    sections: [
      {
        heading: 'Long-Term Contributor Trust Creates Better Data',
        body: 'Fair pay disclosure, accessible dispute channels, and strict privacy boundaries attract thoughtful specialists who catch edge cases.',
      },
    ],
    relatedIds: ['how-project-quality-is-measured', 'multilingual-ai-evaluation'],
  },
  {
    id: 'multilingual-ai-evaluation',
    title: 'Designing Multilingual AI Evaluation & Localization Rubrics',
    category: 'company-guides',
    categoryLabel: 'Company Guides',
    attribution: 'OppSift Enterprise Solutions (Orvantis Group LLC)',
    publishedAt: '2026-03-01',
    updatedAt: '2026-03-16',
    readingTime: '5 min read',
    summary:
      'Avoiding literal translation artifacts by testing regional idiom accuracy, cultural appropriateness, and domain fluency.',
    sections: [
      {
        heading: 'Native Regional Nuance Over Generic Translation',
        body: 'Structured language proficiency tiers (reading, writing, speaking, native/fluent) ensure localized evaluation datasets match real regional speakers.',
      },
    ],
    relatedIds: ['how-companies-prepare-projects', 'responsible-human-data-sourcing'],
  },
];

const GLOSSARY_TERMS = [
  ['RLHF (Reinforcement Learning from Human Feedback)', 'Training approach pairing pairwise human preference rankings with reward modeling to align AI responses with helpfulness, accuracy, and safety criteria.'],
  ['SFT (Supervised Fine-Tuning)', 'Post-training phase where models learn from original, high-quality human-written prompt and response pairs.'],
  ['Calibration Batch', 'An initial reference sample used to confirm shared rubric interpretation across contributors and reviewers before full launch.'],
  ['Non-Self-Approval QA', 'Workflow safeguard preventing contributors or administrators from approving their own work submissions without independent review.'],
  ['Skills Passport', 'OppSift’s structured credential view distinguishing self-declared skills from assessment-verified and project-qualified capabilities.'],
  ['Dual-Consensus Review', 'Quality assurance configuration requiring two independent reviewers to agree on complex annotations or escalate edge cases.'],
  ['Managed Pilot', 'Model A engagement where Orvantis Group LLC operations teams coordinate scoping, staffing, QA, and delivery directly for an AI organization.'],
];

const RESOURCE_TABS: Array<{ key: ResourcesSectionKey; label: string; to: string }> = [
  { key: 'all', label: 'All Guides', to: '/resources' },
  { key: 'ai-training', label: 'AI Training', to: '/resources/ai-training' },
  { key: 'contributor-guides', label: 'Contributor Guides', to: '/resources/contributor-guides' },
  { key: 'company-guides', label: 'Company Guides', to: '/resources/company-guides' },
  { key: 'quality', label: 'Quality', to: '/resources/quality' },
  { key: 'faq', label: 'FAQ', to: '/resources/faq' },
  { key: 'glossary', label: 'Glossary', to: '/resources/glossary' },
];

export function ResourcesPage({ section = 'all' }: { section?: ResourcesSectionKey }) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [selectedArticleId, setSelectedArticleId] = useState<string>(ARTICLES[0].id);

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ARTICLES.filter((a) => {
      if (section !== 'all' && section !== 'faq' && section !== 'glossary' && a.category !== section) {
        return false;
      }
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [section, search]);

  const activeArticle =
    filteredArticles.find((a) => a.id === selectedArticleId) ||
    filteredArticles[0] ||
    ARTICLES[0];

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      pushToast({
        tone: 'success',
        title: 'Resource link copied',
        description: activeArticle.title,
      });
    } catch {
      pushToast({
        tone: 'info',
        title: 'Share URL ready',
        description: window.location.href,
      });
    }
  };

  return (
    <PageLayout
      title="Resources & Knowledge Centre"
      description="Educational guides on AI training, RLHF, data annotation, contributor portfolios, and quality governance from OppSift."
    >
      <section className="oppsift-ambient-hero pt-12 pb-8 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-3xl space-y-2.5">
              <p className="text-xs font-semibold text-[#3B63F5]">
                OppSift Resources &amp; Knowledge Centre
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#192448] text-balance">
                Guides, workflows, and terminology for AI data operations
              </h1>
              <p className="text-sm text-[#737B91]">
                Authoritative documentation published by OppSift Editorial &amp; Operations
                (Orvantis Group LLC).
              </p>
            </div>
            {section !== 'faq' && section !== 'glossary' && (
              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 text-[#737B91] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search guides..."
                  aria-label="Search resources"
                  className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-white border border-[#ECECF5] text-sm text-[#192448]"
                />
              </div>
            )}
          </div>

          <nav
            aria-label="Resources sections"
            className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5] w-fit"
          >
            {RESOURCE_TABS.map((t) => (
              <NavLink
                key={t.key}
                to={t.to}
                end={t.to === '/resources'}
                className={({ isActive }) =>
                  `px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive || section === t.key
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

      {section === 'faq' ? (
        <FaqAccordion />
      ) : section === 'glossary' ? (
        <section className="py-12 sm:py-16 bg-white">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#192448] mb-4">
              AI Training &amp; Evaluation Glossary
            </h2>
            <div className="divide-y divide-[#ECECF5] border border-[#ECECF5] rounded-2xl bg-white">
              {GLOSSARY_TERMS.map(([term, def]) => (
                <div key={term} className="p-5 sm:p-6 space-y-1.5">
                  <h3 className="font-display text-base font-bold text-[#192448]">{term}</h3>
                  <p className="text-sm text-[#737B91] leading-relaxed">{def}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="py-12 sm:py-16 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              {filteredArticles.length === 0 ? (
                <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 text-sm text-[#737B91]">
                  No guides matched your search query.
                </div>
              ) : (
                filteredArticles.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setSelectedArticleId(art.id)}
                    className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer space-y-1.5 ${
                      activeArticle.id === art.id
                        ? 'bg-white border-[#3B63F5] shadow-[0_8px_24px_-14px_rgba(59,99,245,0.22)]'
                        : 'bg-[#F8F8FF]/70 border-[#ECECF5] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs text-[#737B91]">
                      <span className="font-semibold text-[#3B63F5]">{art.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{art.readingTime}</span>
                    </div>
                    <div className="font-display text-base font-bold text-[#192448]">
                      {art.title}
                    </div>
                    <p className="text-xs text-[#737B91] line-clamp-2">{art.summary}</p>
                  </button>
                ))
              )}
            </div>

            <article className="lg:col-span-7 rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-9 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECECF5] pb-4 text-xs text-[#737B91]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#3B63F5]">
                    {activeArticle.categoryLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Published {activeArticle.publishedAt}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {activeArticle.updatedAt}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {activeArticle.readingTime}
                  </span>
                </div>
                <Button variant="secondary" size="sm" onClick={handleShare}>
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </Button>
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#192448]">
                  {activeArticle.title}
                </h2>
                <p className="text-xs font-medium text-[#737B91]">
                  Attribution: {activeArticle.attribution}
                </p>
                <p className="text-base text-[#475577] leading-relaxed">
                  {activeArticle.summary}
                </p>
              </div>

              <div className="space-y-5 pt-2">
                {activeArticle.sections.map((sec) => (
                  <div key={sec.heading} className="space-y-1.5">
                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      {sec.heading}
                    </h3>
                    <p className="text-sm text-[#475577] leading-relaxed">{sec.body}</p>
                  </div>
                ))}
              </div>

              <div className="border-t border-[#ECECF5] pt-5 space-y-3">
                <div className="text-xs font-semibold text-[#192448]">Related Resources</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeArticle.relatedIds
                    .map((id) => ARTICLES.find((a) => a.id === id))
                    .filter((item): item is ResourceArticle => Boolean(item))
                    .map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => setSelectedArticleId(rel.id)}
                        className="text-left rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 hover:border-[#3B63F5]/40 cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-[#3B63F5]">
                          {rel.categoryLabel}
                        </div>
                        <div className="text-sm font-bold text-[#192448] mt-0.5">{rel.title}</div>
                      </button>
                    ))}
                </div>
              </div>
            </article>
          </div>
        </section>
      )}
    </PageLayout>
  );
}
