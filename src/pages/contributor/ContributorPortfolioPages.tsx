import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Layers,
  Lock,
  Plus,
  Printer,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  ContributorPortfolio,
  PortfolioCaseStudy,
  PortfolioThemeKey,
  PortfolioVisibility,
  PortfolioWorkSample,
  SkillPassportItem,
} from '../../types/platformExtended';

const PORTFOLIO_THEMES: Array<{
  key: PortfolioThemeKey;
  name: string;
  description: string;
  accentClass: string;
}> = [
  {
    key: 'clean_professional',
    name: 'Clean Professional',
    description: 'Balanced light editorial layout tailored for multi-domain reviewers.',
    accentClass: 'border-[#3B63F5]/30 bg-[#F8F8FF]',
  },
  {
    key: 'technical_expert',
    name: 'Technical & Code Specialist',
    description: 'Emphasizes engineering architecture, tooling, and monospace code excerpts.',
    accentClass: 'border-[#7143EC]/30 bg-[#F0EBFF]/40',
  },
  {
    key: 'researcher_academic',
    name: 'Researcher & Academic',
    description: 'Prioritizes methodology narratives, publications, and evidence audits.',
    accentClass: 'border-[#192448]/25 bg-white',
  },
  {
    key: 'creative_specialist',
    name: 'Creative & Writing Specialist',
    description: 'Editorial showcase focused on writing samples, style guides, and rewrites.',
    accentClass: 'border-[#A64EDB]/30 bg-[#F8F8FF]',
  },
  {
    key: 'finance_professional',
    name: 'Finance & Analytical Expert',
    description: 'Structured tables for quantitative metrics, domain fluency, and credentials.',
    accentClass: 'border-emerald-300 bg-emerald-50/30',
  },
];

function PortfolioSubNav() {
  const items = [
    { label: 'Overview', to: '/contributor/portfolio' },
    { label: 'Portfolio Builder', to: '/contributor/portfolio/builder' },
    { label: 'Preview Portfolio', to: '/contributor/portfolio/preview' },
    { label: 'Visibility & Settings', to: '/contributor/portfolio/settings' },
  ];
  return (
    <nav aria-label="Portfolio sections" className="flex flex-wrap gap-2">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/contributor/portfolio'}
          className={({ isActive }) =>
            `px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
              isActive
                ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                : 'bg-white text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

function computePortfolioCompletion(p: ContributorPortfolio): number {
  const checks = [
    Boolean(p.fullName.trim() && p.headline.trim()),
    Boolean(p.executiveBio.trim()),
    p.domainTags.length > 0,
    p.skillsPassport.length > 0,
    p.languageMatrix.length > 0,
    p.experienceTimeline.length > 0,
    p.caseStudies.length > 0,
    p.workSamples.length > 0,
    p.education.length > 0,
    Boolean(p.weeklyCapacity.trim()),
  ];
  const passed = checks.filter(Boolean).length;
  return Math.round((passed / checks.length) * 100);
}

export function PortfolioDocumentView({
  portfolio,
  isPublicRoute = false,
}: {
  portfolio: ContributorPortfolio;
  isPublicRoute?: boolean;
}) {
  const themeAccent =
    portfolio.theme === 'technical_expert'
      ? 'border-t-4 border-t-[#3B63F5]'
      : portfolio.theme === 'researcher_academic'
        ? 'border-t-4 border-t-[#192448]'
        : portfolio.theme === 'creative_specialist'
          ? 'border-t-4 border-t-[#A64EDB]'
          : portfolio.theme === 'finance_professional'
            ? 'border-t-4 border-t-emerald-600'
            : 'border-t-4 border-t-[#7143EC]';

  return (
    <article
      className={`rounded-3xl bg-white border border-[#ECECF5] ${themeAccent} p-6 sm:p-10 space-y-8 shadow-[0_18px_50px_-24px_rgba(25,36,72,0.12)] print:shadow-none print:border-0`}
    >
      {/* Section A: Hero Identity */}
      <header className="flex flex-col md:flex-row md:items-start justify-between gap-6 border-b border-[#ECECF5] pb-7">
        <div className="space-y-2.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            {portfolio.isPreviewRecord && (
              <StatusTag label="Preview Portfolio" tone="lavender" />
            )}
            <StatusTag
              label={
                portfolio.availabilityStatus === 'available_now'
                  ? 'Available for project invitations'
                  : portfolio.availabilityStatus === 'limited_availability'
                    ? 'Limited availability'
                    : 'Currently unavailable'
              }
              tone={
                portfolio.availabilityStatus === 'available_now'
                  ? 'success'
                  : portfolio.availabilityStatus === 'limited_availability'
                    ? 'info'
                    : 'neutral'
              }
            />
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#192448]">
            {portfolio.fullName}
          </h2>
          <p className="text-base font-medium text-[#4C5570]">{portfolio.headline}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#737B91] pt-1">
            <span>{portfolio.country}</span>
            <span>Timezone: {portfolio.timezone}</span>
            <span>Languages: {portfolio.languagesSummary}</span>
            {portfolio.weeklyCapacity && <span>Capacity: {portfolio.weeklyCapacity}</span>}
          </div>
        </div>

        {!isPublicRoute && (
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="w-4 h-4" />
              Export / Print PDF
            </Button>
          </div>
        )}
      </header>

      {/* Section B: Executive Bio & Value Proposition */}
      {(portfolio.executiveBio || portfolio.valueProposition) && (
        <section className="space-y-3">
          <h3 className="font-display text-sm uppercase tracking-wider font-bold text-[#737B91]">
            Executive Summary
          </h3>
          {portfolio.executiveBio && (
            <p className="text-sm sm:text-[15px] text-[#192448] leading-relaxed">
              {portfolio.executiveBio}
            </p>
          )}
          {portfolio.valueProposition && (
            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-sm text-[#4C5570]">
              <span className="font-semibold text-[#192448]">Core Focus: </span>
              {portfolio.valueProposition}
            </div>
          )}
        </section>
      )}

      {/* Section C & D: Domains & Verification Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#3B63F5]" />
            Domain &amp; AI Workflow Expertise
          </h3>
          <div className="space-y-2 text-xs">
            <div>
              <span className="font-semibold text-[#192448]">Domains: </span>
              <span className="text-[#4C5570]">
                {portfolio.domainTags.join(' · ') || 'None specified'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-[#192448]">AI Workflows: </span>
              <span className="text-[#4C5570]">
                {portfolio.aiWorkflowExperience.join(' · ') || 'None specified'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-[#192448]">Tools &amp; Stack: </span>
              <span className="text-[#4C5570]">
                {portfolio.toolsAndTechnologies.join(' · ') || 'None specified'}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#7143EC]" />
            Platform Credentials &amp; Verification Status
          </h3>
          {portfolio.verifiedBadges.length === 0 ? (
            <p className="text-xs text-[#737B91]">
              No server-verified badges issued yet. Self-declared items below are clearly labeled.
            </p>
          ) : (
            <div className="space-y-2">
              {portfolio.verifiedBadges.map((badge) => (
                <div
                  key={badge.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#ECECF5] px-3 py-2 text-xs"
                >
                  <span className="font-medium text-[#192448]">{badge.label}</span>
                  <StatusTag
                    label={badge.status === 'verified' ? 'Verified' : 'Unverified / Preview'}
                    tone={badge.status === 'verified' ? 'success' : 'neutral'}
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Section E & F: Skills Passport & Language Matrix */}
      <section className="space-y-3">
        <h3 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
          <Award className="w-4 h-4 text-[#3B63F5]" />
          Skills Passport
        </h3>
        {portfolio.skillsPassport.length === 0 ? (
          <p className="text-xs text-[#737B91]">No skills listed.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {portfolio.skillsPassport.map((skill) => (
              <div
                key={skill.id}
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#192448]">
                    {skill.skillName}
                  </span>
                  <StatusTag
                    label={
                      skill.source === 'self_declared'
                        ? 'Self-declared'
                        : skill.source.replace(/_/g, ' ')
                    }
                    tone={skill.source === 'self_declared' ? 'neutral' : 'success'}
                  />
                </div>
                <div className="text-xs text-[#737B91]">
                  {skill.category} · {skill.proficiencyLevel}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {portfolio.languageMatrix.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display text-base font-bold text-[#192448]">
            Language Matrix
          </h3>
          <div className="overflow-x-auto rounded-2xl border border-[#ECECF5]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8F8FF] text-[#737B91] border-b border-[#ECECF5]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Language</th>
                  <th className="py-2.5 px-4 font-semibold">Reading</th>
                  <th className="py-2.5 px-4 font-semibold">Writing</th>
                  <th className="py-2.5 px-4 font-semibold">Speaking</th>
                  <th className="py-2.5 px-4 font-semibold">Domain Fluency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECF5]">
                {portfolio.languageMatrix.map((l) => (
                  <tr key={l.language}>
                    <td className="py-2.5 px-4 font-semibold text-[#192448]">{l.language}</td>
                    <td className="py-2.5 px-4 text-[#4C5570]">{l.reading}</td>
                    <td className="py-2.5 px-4 text-[#4C5570]">{l.writing}</td>
                    <td className="py-2.5 px-4 text-[#4C5570]">{l.speaking}</td>
                    <td className="py-2.5 px-4 text-[#4C5570]">{l.domainFluency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section H: Case Studies */}
      {portfolio.caseStudies.length > 0 && (
        <section className="space-y-4">
          <h3 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#7143EC]" />
            Redacted AI Training &amp; Domain Case Studies
          </h3>
          <div className="grid grid-cols-1 gap-4">
            {portfolio.caseStudies.map((cs) => (
              <div
                key={cs.id}
                className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-[#3B63F5]">{cs.domain}</span>
                    <h4 className="font-display text-base font-bold text-[#192448]">
                      {cs.title}
                    </h4>
                  </div>
                  <StatusTag label="Redaction Confirmed" tone="success" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#4C5570]">
                  <div>
                    <span className="font-semibold text-[#192448] block">Problem</span>
                    {cs.problemStatement}
                  </div>
                  <div>
                    <span className="font-semibold text-[#192448] block">Methodology</span>
                    {cs.approachMethodology}
                  </div>
                  <div>
                    <span className="font-semibold text-[#192448] block">Deliverable</span>
                    {cs.deliverableSummary}
                  </div>
                  <div>
                    <span className="font-semibold text-[#192448] block">Outcome</span>
                    {cs.measurableOutcome}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section I: Work Samples */}
      {portfolio.workSamples.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#3B63F5]" />
            Work Samples
          </h3>
          <div className="space-y-3">
            {portfolio.workSamples.map((ws) => (
              <div
                key={ws.id}
                className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#192448]">{ws.title}</div>
                  <StatusTag label={ws.sampleType.replace(/_/g, ' ')} tone="lavender" />
                </div>
                <p className="text-xs text-[#4C5570]">{ws.summary}</p>
                {ws.contentOrUrl && (
                  <pre className="rounded-xl bg-white border border-[#ECECF5] p-3 text-xs font-mono-data text-[#192448] overflow-x-auto whitespace-pre-wrap">
                    {ws.contentOrUrl}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section G & K: Experience & Education */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="space-y-3">
          <h3 className="font-display text-base font-bold text-[#192448]">
            Experience Timeline
          </h3>
          {portfolio.experienceTimeline.length === 0 ? (
            <p className="text-xs text-[#737B91]">No experience entries recorded.</p>
          ) : (
            <div className="space-y-2.5">
              {portfolio.experienceTimeline.map((exp) => (
                <div
                  key={exp.id}
                  className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1"
                >
                  <div className="text-sm font-semibold text-[#192448]">
                    {exp.role} · {exp.organization}
                  </div>
                  <div className="text-xs font-mono-data text-[#737B91]">{exp.period}</div>
                  <p className="text-xs text-[#4C5570]">{exp.impactSummary}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#7143EC]" />
            Education &amp; Publications
          </h3>
          {portfolio.education.map((edu) => (
            <div
              key={edu.id}
              className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-0.5"
            >
              <div className="text-sm font-semibold text-[#192448]">
                {edu.degree} — {edu.field}
              </div>
              <div className="text-xs text-[#737B91]">
                {edu.institution} ({edu.years})
              </div>
            </div>
          ))}
          {portfolio.publications.map((pub) => (
            <div
              key={pub.id}
              className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1"
            >
              <div className="text-sm font-semibold text-[#192448]">{pub.title}</div>
              <div className="text-xs text-[#737B91]">
                {pub.venue} · {pub.year}
              </div>
              <p className="text-xs text-[#4C5570]">{pub.summary}</p>
            </div>
          ))}
        </section>
      </div>
    </article>
  );
}

function usePortfolioData() {
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [portfolio, setPortfolio] = useState<ContributorPortfolio | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ portfolio: ContributorPortfolio }>(
        '/api/v1/portfolios/me',
        { token: sessionToken },
      );
      if (cancelled) return;
      if (res.ok && res.data) {
        setPortfolio(res.data.portfolio);
        setError(null);
      } else {
        setError(res.error?.message || 'Unable to load contributor portfolio.');
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  return { loading, portfolio, setPortfolio, error, sessionToken };
}

export function ContributorPortfolioOverviewPage() {
  const { loading, portfolio, error } = usePortfolioData();
  const { pushToast } = useToast();
  const [copied, setCopied] = useState(false);

  const completion = portfolio ? computePortfolioCompletion(portfolio) : 0;
  const publicUrl = portfolio ? `${window.location.origin}/talent/${portfolio.slug}` : '';

  return (
    <ContributorShell
      title="Expert Portfolio"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Portfolio' },
      ]}
      subtitle="Build a client-ready portfolio showcasing verified capabilities, domain expertise, and redacted AI evaluation case studies."
      actions={
        <div className="flex flex-wrap gap-2">
          <LinkButton to="/contributor/portfolio/builder" variant="primary" size="sm">
            Open Portfolio Builder
          </LinkButton>
          {portfolio && portfolio.visibility !== 'private' && (
            <LinkButton to={`/talent/${portfolio.slug}`} variant="secondary" size="sm">
              View Public Page
              <ExternalLink className="w-3.5 h-3.5" />
            </LinkButton>
          )}
        </div>
      }
    >
      <PortfolioSubNav />

      {loading ? (
        <LoadingState label="Loading expert portfolio..." />
      ) : error || !portfolio ? (
        <EmptyState
          icon={<Globe className="w-6 h-6" />}
          title="Portfolio unavailable"
          description={error || 'Enter a contributor preview or signed-in session to manage your portfolio.'}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="text-xs font-medium text-[#737B91]">Completion</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {completion}%
              </div>
              <div className="text-xs text-[#737B91]">Across 16 structured sections</div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="text-xs font-medium text-[#737B91]">Visibility Mode</div>
              <div className="pt-1">
                <StatusTag
                  label={portfolio.visibility.toUpperCase()}
                  tone={
                    portfolio.visibility === 'public'
                      ? 'success'
                      : portfolio.visibility === 'unlisted'
                        ? 'info'
                        : 'neutral'
                  }
                />
              </div>
              <div className="text-xs text-[#737B91]">
                {portfolio.visibility === 'private'
                  ? 'Hidden from external links'
                  : 'Accessible via /talent/' + portfolio.slug}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="text-xs font-medium text-[#737B91]">Case Studies &amp; Samples</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {portfolio.caseStudies.length + portfolio.workSamples.length}
              </div>
              <div className="text-xs text-[#737B91]">
                {portfolio.caseStudies.length} case studies · {portfolio.workSamples.length} samples
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="text-xs font-medium text-[#737B91]">Recorded Profile Views</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {portfolio.profileViewsCount ?? 0}
              </div>
              <div className="text-xs text-[#737B91]">
                {portfolio.profileViewsCount === null
                  ? 'Tracked once public visits occur'
                  : 'Session visits recorded'}
              </div>
            </div>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Shareable Portfolio URL
                </h2>
                <p className="text-xs text-[#737B91]">
                  Private account details (email, government ID status details, payouts) are automatically excluded from public URLs.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 text-xs font-mono-data text-[#192448]">
                  /talent/{portfolio.slug}
                </code>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(publicUrl);
                    setCopied(true);
                    pushToast({ tone: 'success', title: 'Portfolio URL copied' });
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </Button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Quick Summary Preview
              </h2>
              <Link
                to="/contributor/portfolio/preview"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5] hover:underline"
              >
                <Eye className="w-3.5 h-3.5" />
                Open Full Preview &amp; PDF Print
              </Link>
            </div>
            <p className="text-sm text-[#4C5570] leading-relaxed">
              {portfolio.executiveBio || 'Add an executive bio and redacted case studies in Portfolio Builder.'}
            </p>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}

export function ContributorPortfolioBuilderPage() {
  const { loading, portfolio, setPortfolio, error, sessionToken } = usePortfolioData();
  const { pushToast } = useToast();
  const [saving, setSaving] = useState(false);

  // Quick Case Study draft form state
  const [csTitle, setCsTitle] = useState('');
  const [csDomain, setCsDomain] = useState('AI Response Evaluation');
  const [csProblem, setCsProblem] = useState('');
  const [csMethodology, setCsMethodology] = useState('');
  const [csDeliverable, setCsDeliverable] = useState('');
  const [csOutcome, setCsOutcome] = useState('');
  const [csRedacted, setCsRedacted] = useState(false);

  // Quick Work Sample state
  const [wsTitle, setWsTitle] = useState('');
  const [wsSummary, setWsSummary] = useState('');
  const [wsContent, setWsContent] = useState('');

  async function savePortfolio(next: ContributorPortfolio) {
    setSaving(true);
    const res = await platformApiFetch<{ portfolio: ContributorPortfolio }>(
      '/api/v1/portfolios/me',
      {
        method: 'PUT',
        token: sessionToken,
        body: {
          slug: next.slug,
          visibility: next.visibility,
          theme: next.theme,
          allowCompanyEnquiries: next.allowCompanyEnquiries,
          fullName: next.fullName,
          headline: next.headline,
          country: next.country,
          timezone: next.timezone,
          languagesSummary: next.languagesSummary,
          availabilityStatus: next.availabilityStatus,
          executiveBio: next.executiveBio,
          valueProposition: next.valueProposition,
          focusAreas: next.focusAreas,
          domainTags: next.domainTags,
          aiWorkflowExperience: next.aiWorkflowExperience,
          toolsAndTechnologies: next.toolsAndTechnologies,
          skillsPassport: next.skillsPassport
            .filter((s) => s.source === 'self_declared')
            .map((s) => ({
              ...s,
              source: 'self_declared' as const,
              verifiedAt: null,
            })),
          caseStudies: next.caseStudies,
          workSamples: next.workSamples,
          publications: next.publications,
          preferredEngagementModels: next.preferredEngagementModels,
          weeklyCapacity: next.weeklyCapacity,
        },
      },
    );
    setSaving(false);
    if (res.ok && res.data) {
      setPortfolio(res.data.portfolio);
      pushToast({ tone: 'success', title: 'Portfolio changes saved' });
    } else {
      pushToast({
        tone: 'error',
        title: 'Save failed',
        description: res.error?.message,
      });
    }
  }

  function handleAddCaseStudy() {
    if (!portfolio) return;
    if (!csTitle.trim() || !csProblem.trim() || !csRedacted) {
      pushToast({
        tone: 'error',
        title: 'Redaction confirmation required',
        description:
          'Provide a case study title, problem summary, and confirm that no confidential client data is exposed.',
      });
      return;
    }
    const created: PortfolioCaseStudy = {
      id: `cs-${Date.now().toString(36)}`,
      title: csTitle.trim(),
      domain: csDomain.trim(),
      rolePlayed: portfolio.headline || 'Specialist Contributor',
      problemStatement: csProblem.trim(),
      approachMethodology: csMethodology.trim() || 'Structured rubric evaluation',
      deliverableSummary: csDeliverable.trim() || 'Sanitized evaluation summary',
      measurableOutcome: csOutcome.trim() || 'Validated rubric alignment',
      skillsApplied: portfolio.domainTags.slice(0, 3),
      redactionConfirmed: true,
    };
    const next = { ...portfolio, caseStudies: [created, ...portfolio.caseStudies] };
    setPortfolio(next);
    setCsTitle('');
    setCsProblem('');
    setCsMethodology('');
    setCsDeliverable('');
    setCsOutcome('');
    setCsRedacted(false);
  }

  function handleAddWorkSample() {
    if (!portfolio || !wsTitle.trim()) return;
    const sample: PortfolioWorkSample = {
      id: `ws-${Date.now().toString(36)}`,
      title: wsTitle.trim(),
      sampleType: 'evaluation_critique',
      summary: wsSummary.trim() || 'Publicly shareable sanitized sample.',
      contentOrUrl: wsContent.trim(),
      skills: [],
    };
    setPortfolio({ ...portfolio, workSamples: [sample, ...portfolio.workSamples] });
    setWsTitle('');
    setWsSummary('');
    setWsContent('');
  }

  function handleAddSelfDeclaredSkill(name: string) {
    if (!portfolio || !name.trim()) return;
    const entry: SkillPassportItem = {
      id: `sp-${Date.now().toString(36)}`,
      skillName: name.trim(),
      category: 'Domain & Technical',
      source: 'self_declared',
      proficiencyLevel: 'advanced',
      evidenceLabel: 'Self-declared portfolio skill',
      verifiedAt: null,
    };
    setPortfolio({
      ...portfolio,
      skillsPassport: [...portfolio.skillsPassport, entry],
    });
  }

  return (
    <ContributorShell
      title="Portfolio Builder"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Portfolio', href: '/contributor/portfolio' },
        { label: 'Builder' },
      ]}
      actions={
        portfolio ? (
          <Button
            variant="primary"
            size="sm"
            loading={saving}
            onClick={() => savePortfolio(portfolio)}
          >
            Save Portfolio
          </Button>
        ) : undefined
      }
    >
      <PortfolioSubNav />

      {loading ? (
        <LoadingState label="Loading portfolio builder..." />
      ) : error || !portfolio ? (
        <EmptyState
          icon={<FileText className="w-6 h-6" />}
          title="Portfolio builder unavailable"
          description={error || 'Start a contributor session to customize your portfolio.'}
        />
      ) : (
        <div className="space-y-6">
          {/* Sections A & B */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#192448]">
              Identity, Executive Bio &amp; Capacity (Sections A–C)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Display Full Name</span>
                <input
                  type="text"
                  value={portfolio.fullName}
                  onChange={(e) => setPortfolio({ ...portfolio, fullName: e.target.value })}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Expert Headline</span>
                <input
                  type="text"
                  value={portfolio.headline}
                  onChange={(e) => setPortfolio({ ...portfolio, headline: e.target.value })}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Country</span>
                <input
                  type="text"
                  value={portfolio.country}
                  onChange={(e) => setPortfolio({ ...portfolio, country: e.target.value })}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Weekly Capacity</span>
                <input
                  type="text"
                  value={portfolio.weeklyCapacity}
                  onChange={(e) =>
                    setPortfolio({ ...portfolio, weeklyCapacity: e.target.value })
                  }
                  placeholder="15–25 hours / week"
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Executive Bio</span>
              <textarea
                rows={4}
                value={portfolio.executiveBio}
                onChange={(e) =>
                  setPortfolio({ ...portfolio, executiveBio: e.target.value })
                }
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm text-[#192448]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#192448]">
                Value Proposition for AI Teams
              </span>
              <input
                type="text"
                value={portfolio.valueProposition}
                onChange={(e) =>
                  setPortfolio({ ...portfolio, valueProposition: e.target.value })
                }
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">
                  Domain Tags (comma-separated)
                </span>
                <input
                  type="text"
                  value={portfolio.domainTags.join(', ')}
                  onChange={(e) =>
                    setPortfolio({
                      ...portfolio,
                      domainTags: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">
                  AI Workflows (comma-separated)
                </span>
                <input
                  type="text"
                  value={portfolio.aiWorkflowExperience.join(', ')}
                  onChange={(e) =>
                    setPortfolio({
                      ...portfolio,
                      aiWorkflowExperience: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>
            </div>
          </section>

          {/* Section E: Skills Passport Manager */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Skills Passport Entries (Section E)
                </h2>
                <p className="text-xs text-[#737B91]">
                  Self-declared skills can be added here; verified credentials and assessment results remain server-controlled.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const nextSkill = window.prompt('Enter a skill name (e.g. RLHF Ranking):');
                  if (nextSkill) handleAddSelfDeclaredSkill(nextSkill);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Self-Declared Skill
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {portfolio.skillsPassport.map((sk) => (
                <div
                  key={sk.id}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-1.5 text-xs"
                >
                  <span className="font-semibold text-[#192448]">{sk.skillName}</span>
                  <span className="text-[#737B91]">
                    ({sk.source === 'self_declared' ? 'Self-declared' : sk.source})
                  </span>
                  {sk.source === 'self_declared' && (
                    <button
                      type="button"
                      aria-label={`Remove ${sk.skillName}`}
                      onClick={() =>
                        setPortfolio({
                          ...portfolio,
                          skillsPassport: portfolio.skillsPassport.filter((s) => s.id !== sk.id),
                        })
                      }
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Section H: Case Study Builder */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Case Study Builder (Section H)
              </h2>
              <p className="text-xs text-[#737B91]">
                Showcase real evaluation methodology while strictly protecting client confidentiality.
              </p>
            </div>

            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={csTitle}
                  onChange={(e) => setCsTitle(e.target.value)}
                  placeholder="Case study title..."
                  className="rounded-xl border border-[#ECECF5] bg-white px-3.5 py-2 text-sm text-[#192448]"
                />
                <input
                  type="text"
                  value={csDomain}
                  onChange={(e) => setCsDomain(e.target.value)}
                  placeholder="Domain (e.g. Coding Evaluation)"
                  className="rounded-xl border border-[#ECECF5] bg-white px-3.5 py-2 text-sm text-[#192448]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <textarea
                  rows={2}
                  value={csProblem}
                  onChange={(e) => setCsProblem(e.target.value)}
                  placeholder="Problem / evaluation challenge (redacted)..."
                  className="rounded-xl border border-[#ECECF5] bg-white p-3 text-sm text-[#192448]"
                />
                <textarea
                  rows={2}
                  value={csMethodology}
                  onChange={(e) => setCsMethodology(e.target.value)}
                  placeholder="Methodology & rubric criteria..."
                  className="rounded-xl border border-[#ECECF5] bg-white p-3 text-sm text-[#192448]"
                />
                <input
                  type="text"
                  value={csDeliverable}
                  onChange={(e) => setCsDeliverable(e.target.value)}
                  placeholder="Deliverable summary..."
                  className="rounded-xl border border-[#ECECF5] bg-white px-3.5 py-2 text-sm text-[#192448]"
                />
                <input
                  type="text"
                  value={csOutcome}
                  onChange={(e) => setCsOutcome(e.target.value)}
                  placeholder="Measurable or qualitative outcome..."
                  className="rounded-xl border border-[#ECECF5] bg-white px-3.5 py-2 text-sm text-[#192448]"
                />
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#192448]">
                <input
                  type="checkbox"
                  checked={csRedacted}
                  onChange={(e) => setCsRedacted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm this case study contains zero confidential client data, proprietary prompts, NDA materials, or personally identifiable information.
                </span>
              </label>

              <Button variant="secondary" size="sm" onClick={handleAddCaseStudy}>
                <Plus className="w-3.5 h-3.5" />
                Add Redacted Case Study
              </Button>
            </div>

            {portfolio.caseStudies.length > 0 && (
              <div className="space-y-2.5">
                {portfolio.caseStudies.map((cs) => (
                  <div
                    key={cs.id}
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#192448]">{cs.title}</div>
                      <div className="text-xs text-[#737B91]">{cs.domain} · {cs.problemStatement}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPortfolio({
                          ...portfolio,
                          caseStudies: portfolio.caseStudies.filter((item) => item.id !== cs.id),
                        })
                      }
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section I: Work Samples */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#192448]">
              Work Samples (Section I)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={wsTitle}
                onChange={(e) => setWsTitle(e.target.value)}
                placeholder="Sample title..."
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
              />
              <input
                type="text"
                value={wsSummary}
                onChange={(e) => setWsSummary(e.target.value)}
                placeholder="Short summary..."
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
              />
            </div>
            <textarea
              rows={3}
              value={wsContent}
              onChange={(e) => setWsContent(e.target.value)}
              placeholder="Paste sanitized critique, rubric example, or code snippet..."
              className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm font-mono-data text-[#192448]"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button variant="secondary" size="sm" onClick={handleAddWorkSample}>
                <Plus className="w-3.5 h-3.5" />
                Add Work Sample
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={saving}
                onClick={() => savePortfolio(portfolio)}
              >
                Save All Portfolio Changes
              </Button>
            </div>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}

export function ContributorPortfolioPreviewPage() {
  const { loading, portfolio, error } = usePortfolioData();
  return (
    <ContributorShell
      title="Portfolio Preview"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Portfolio', href: '/contributor/portfolio' },
        { label: 'Preview' },
      ]}
      actions={
        portfolio ? (
          <LinkButton to="/contributor/portfolio/settings" variant="secondary" size="sm">
            Change Layout or Visibility
          </LinkButton>
        ) : undefined
      }
    >
      <div className="print:hidden">
        <PortfolioSubNav />
      </div>
      {loading ? (
        <LoadingState label="Rendering portfolio preview..." />
      ) : error || !portfolio ? (
        <EmptyState
          icon={<Eye className="w-6 h-6" />}
          title="No portfolio loaded"
          description={error || 'Unable to inspect portfolio preview.'}
        />
      ) : (
        <PortfolioDocumentView portfolio={portfolio} />
      )}
    </ContributorShell>
  );
}

export function ContributorPortfolioSettingsPage() {
  const { loading, portfolio, setPortfolio, error, sessionToken } = usePortfolioData();
  const { pushToast } = useToast();
  const [saving, setSaving] = useState(false);

  async function handleSaveSettings() {
    if (!portfolio) return;
    setSaving(true);
    const res = await platformApiFetch<{ portfolio: ContributorPortfolio }>(
      '/api/v1/portfolios/me',
      {
        method: 'PUT',
        token: sessionToken,
        body: {
          slug: portfolio.slug,
          visibility: portfolio.visibility,
          theme: portfolio.theme,
          allowCompanyEnquiries: portfolio.allowCompanyEnquiries,
        },
      },
    );
    setSaving(false);
    if (res.ok && res.data) {
      setPortfolio(res.data.portfolio);
      pushToast({ tone: 'success', title: 'Portfolio settings saved' });
    } else {
      pushToast({
        tone: 'error',
        title: 'Unable to save settings',
        description: res.error?.message,
      });
    }
  }

  return (
    <ContributorShell
      title="Portfolio Visibility & Layout"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Portfolio', href: '/contributor/portfolio' },
        { label: 'Settings' },
      ]}
    >
      <PortfolioSubNav />

      {loading ? (
        <LoadingState label="Loading portfolio settings..." />
      ) : error || !portfolio ? (
        <EmptyState
          icon={<Settings className="w-6 h-6" />}
          title="Settings unavailable"
          description={error || 'Start a contributor session to configure portfolio settings.'}
        />
      ) : (
        <div className="max-w-4xl space-y-6">
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#192448]">
              Visibility &amp; Custom Public URL
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  ['public', 'Public', 'Discoverable by companies and accessible via /talent/slug.'],
                  ['unlisted', 'Unlisted', 'Accessible only to recipients with your direct link.'],
                  ['private', 'Private', 'Only visible to you inside your Contributor Workspace.'],
                ] as Array<[PortfolioVisibility, string, string]>
              ).map(([val, label, note]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setPortfolio({ ...portfolio, visibility: val })}
                  className={`rounded-2xl border p-4 text-left space-y-1 transition-all cursor-pointer ${
                    portfolio.visibility === val
                      ? 'bg-[#F0EBFF]/70 border-[#7143EC]'
                      : 'bg-[#F8F8FF] border-[#ECECF5]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#192448]">{label}</span>
                    {val === 'private' ? (
                      <Lock className="w-3.5 h-3.5 text-[#737B91]" />
                    ) : (
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${
                          portfolio.visibility === val ? 'text-[#7143EC]' : 'text-[#737B91]/40'
                        }`}
                      />
                    )}
                  </div>
                  <p className="text-xs text-[#737B91]">{note}</p>
                </button>
              ))}
            </div>

            <label className="block space-y-1 pt-2">
              <span className="text-xs font-semibold text-[#192448]">
                Custom Portfolio Slug (/talent/...)
              </span>
              <input
                type="text"
                value={portfolio.slug}
                onChange={(e) =>
                  setPortfolio({ ...portfolio, slug: e.target.value.toLowerCase() })
                }
                className="w-full max-w-md rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm font-mono-data text-[#192448]"
              />
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={portfolio.allowCompanyEnquiries}
                onChange={(e) =>
                  setPortfolio({ ...portfolio, allowCompanyEnquiries: e.target.checked })
                }
              />
              <span className="text-sm text-[#192448]">
                Allow verified OppSift organizations to send project invitations from my portfolio
              </span>
            </label>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#192448]">
              Safe Editorial Layout Presets
            </h2>
            <p className="text-xs text-[#737B91]">
              All presets strictly follow OppSift&apos;s light-mode design system without arbitrary raw HTML/CSS injection.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PORTFOLIO_THEMES.map((theme) => (
                <button
                  key={theme.key}
                  type="button"
                  onClick={() => setPortfolio({ ...portfolio, theme: theme.key })}
                  className={`rounded-2xl border p-4 text-left space-y-1 transition-all cursor-pointer ${
                    portfolio.theme === theme.key
                      ? 'border-[#3B63F5] ring-2 ring-[#3B63F5]/20 bg-[#F8F8FF]'
                      : theme.accentClass
                  }`}
                >
                  <div className="text-sm font-bold text-[#192448]">{theme.name}</div>
                  <p className="text-xs text-[#737B91]">{theme.description}</p>
                </button>
              ))}
            </div>

            <div className="pt-2">
              <Button
                variant="primary"
                size="sm"
                loading={saving}
                onClick={handleSaveSettings}
              >
                Save Visibility &amp; Theme
              </Button>
            </div>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
