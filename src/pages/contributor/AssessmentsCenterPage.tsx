import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  FileCheck2,
  Filter,
  Search,
} from 'lucide-react';
import { LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { ALL_ASSESSMENT_CATEGORIES } from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  AssessmentAttempt,
  AssessmentCatalogStatus,
  AssessmentCategory,
  AssessmentDefinition,
  AssessmentResult,
} from '../../types/contributorPlatform';

type FilterTab =
  | 'all'
  | 'required'
  | 'available'
  | 'in_progress'
  | 'submitted'
  | 'awaiting_evaluation'
  | 'passed'
  | 'not_passed';

function resolveAssessmentStatus(
  def: AssessmentDefinition,
  attempts: AssessmentAttempt[],
  results: AssessmentResult[],
): AssessmentCatalogStatus {
  const latestResult = results.find((r) => r.assessmentId === def.id);
  if (latestResult) {
    if (latestResult.status === 'passed') return 'passed';
    if (latestResult.status === 'not_passed') return 'not_passed';
    if (latestResult.status === 'under_evaluation') return 'awaiting_evaluation';
    if (latestResult.status === 'submitted') return 'submitted';
  }
  const activeAttempt = attempts.find(
    (a) => a.assessmentId === def.id && a.status === 'in_progress',
  );
  if (activeAttempt) return 'in_progress';
  if (!def.eligible) return 'locked';
  return 'available';
}

function statusTone(status: AssessmentCatalogStatus): StatusTone {
  switch (status) {
    case 'passed':
      return 'success';
    case 'not_passed':
      return 'danger';
    case 'awaiting_evaluation':
    case 'submitted':
      return 'lavender';
    case 'in_progress':
      return 'info';
    case 'locked':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function AssessmentsCenterPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assessments, setAssessments] = useState<AssessmentDefinition[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [results, setResults] = useState<AssessmentResult[]>([]);
  const [statusFilter, setStatusFilter] = useState<FilterTab>('all');
  const [selectedCategory, setSelectedCategory] = useState<AssessmentCategory | 'all'>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [aRes, attRes, rRes] = await Promise.all([
          adapter.assessments.listAssessments(),
          adapter.assessments.listAttempts(),
          adapter.assessments.listResults(),
        ]);
        if (cancelled) return;
        setAssessments(aRes.data || []);
        setAttempts(attRes.data || []);
        setResults(rRes.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load assessments.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  const enriched = useMemo(() => {
    return assessments.map((def) => ({
      def,
      status: resolveAssessmentStatus(def, attempts, results),
      latestResult: results.find((r) => r.assessmentId === def.id) || null,
    }));
  }, [assessments, attempts, results]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ def, status }) => {
      if (selectedCategory !== 'all' && def.category !== selectedCategory) return false;
      if (statusFilter === 'required' && !def.requiredForOnboarding) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'required' &&
        status !== statusFilter
      ) {
        return false;
      }
      if (q) {
        const matchText =
          `${def.title} ${def.category} ${def.description} ${def.skillsTested.join(' ')}`.toLowerCase();
        if (!matchText.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, selectedCategory, statusFilter, search]);

  return (
    <ContributorShell
      title="Assessment Centre"
      breadcrumbs={[{ label: 'Contributor', href: '/contributor/dashboard' }, { label: 'Assessments' }]}
    >
      {loading ? (
        <LoadingState label="Loading assessments..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#192448]">
                  Skills & Qualification Assessments
                </h2>
                <p className="text-sm text-[#737B91] mt-1">
                  Assessments verify subject expertise, instruction adherence, and evaluation rigor before qualifying for specialist projects.
                </p>
              </div>
              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-[#737B91] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by skill or title..."
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] pl-9 pr-3 py-2 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', 'All'],
                  ['required', 'Required'],
                  ['available', 'Available'],
                  ['in_progress', 'In progress'],
                  ['submitted', 'Submitted'],
                  ['awaiting_evaluation', 'Awaiting evaluation'],
                  ['passed', 'Passed'],
                  ['not_passed', 'Not passed'],
                ] as Array<[FilterTab, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    statusFilter === key
                      ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                      : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <Filter className="w-4 h-4 text-[#737B91]" />
              <select
                value={selectedCategory}
                onChange={(e) =>
                  setSelectedCategory(e.target.value as AssessmentCategory | 'all')
                }
                aria-label="Filter by assessment category"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448] focus:outline-none focus:border-[#3B63F5]"
              >
                <option value="all">All 21 Assessment Categories</option>
                {ALL_ASSESSMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {filtered.length === 0 ? (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-10 text-center space-y-2">
              <FileCheck2 className="w-8 h-8 text-[#7143EC] mx-auto" />
              <h3 className="font-display text-lg font-bold text-[#192448]">
                No assessments match the active view
              </h3>
              <p className="text-sm text-[#737B91] max-w-lg mx-auto">
                {assessments.length === 0
                  ? 'No official assessments are published or assigned in this environment yet. Published qualification modules will appear here when configured.'
                  : 'Try clearing your category or status filter to inspect available modules.'}
              </p>
            </section>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filtered.map(({ def, status, latestResult }) => (
                <article
                  key={def.id}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-5 hover:border-[#3B63F5]/30 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#7143EC]">
                        {def.category}
                      </span>
                      <div className="flex items-center gap-2">
                        {def.isPracticePreview && (
                          <StatusTag label="Practice preview" tone="lavender" />
                        )}
                        <StatusTag
                          label={status.replace(/_/g, ' ')}
                          tone={statusTone(status)}
                        />
                      </div>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      {def.title}
                    </h3>

                    <p className="text-sm text-[#737B91] leading-relaxed">
                      {def.description}
                    </p>

                    <div className="text-xs text-[#4C5570] space-y-1">
                      <div>
                        <span className="font-semibold text-[#192448]">Skills tested:</span>{' '}
                        {def.skillsTested.join(' · ')}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[#737B91]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {def.timeLimitMinutes
                            ? `${def.timeLimitMinutes} min limit`
                            : 'Untimed'}
                        </span>
                        <span>·</span>
                        <span>{def.formatSummary}</span>
                        <span>·</span>
                        <span>
                          {def.allowSaveAndResume
                            ? 'Save & resume supported'
                            : 'Single sitting'}
                        </span>
                      </div>
                      <div className="text-[#737B91]">{def.retakePolicySummary}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#ECECF5]">
                    {latestResult ? (
                      <LinkButton
                        to={`/contributor/assessments/${def.id}/results/${latestResult.attemptId}`}
                        variant="secondary"
                        size="sm"
                      >
                        View Submission Result
                      </LinkButton>
                    ) : (
                      <span className="text-xs text-[#737B91]">
                        {def.requiredForOnboarding
                          ? 'Required for qualification'
                          : 'Optional qualification'}
                      </span>
                    )}

                    <LinkButton
                      to={`/contributor/assessments/${def.id}`}
                      variant="primary"
                      size="sm"
                    >
                      {status === 'in_progress'
                        ? 'Resume Assessment'
                        : def.isPracticePreview
                          ? 'Open Practice'
                          : 'Review Instructions'}
                      <ArrowRight className="w-4 h-4" />
                    </LinkButton>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </ContributorShell>
  );
}
