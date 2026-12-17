import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Info } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  AssessmentResult,
  AssessmentResultStatus,
} from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';

const ALL_RESULT_STATES: Array<{
  status: AssessmentResultStatus;
  label: string;
  tone: StatusTone;
}> = [
  { status: 'in_progress', label: 'In progress', tone: 'info' },
  { status: 'submitted', label: 'Submitted', tone: 'info' },
  { status: 'under_evaluation', label: 'Under evaluation', tone: 'lavender' },
  { status: 'passed', label: 'Passed', tone: 'success' },
  { status: 'not_passed', label: 'Not passed', tone: 'danger' },
  { status: 'retake_available', label: 'Retake available', tone: 'warning' },
  { status: 'retake_unavailable', label: 'Retake unavailable', tone: 'neutral' },
  { status: 'cancelled', label: 'Cancelled', tone: 'neutral' },
];

export function AssessmentResultsPage() {
  const { assessmentId = '', attemptId = '' } = useParams();
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<AssessmentResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await adapter.assessments.listResults();
      if (cancelled) return;
      const found =
        (res.data || []).find(
          (r) => r.attemptId === attemptId && r.assessmentId === assessmentId,
        ) || null;
      setResult(found);
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter, assessmentId, attemptId]);

  const currentTone =
    ALL_RESULT_STATES.find((s) => s.status === result?.status)?.tone || 'lavender';

  return (
    <ContributorShell
      title="Assessment Outcome"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Assessments', href: '/contributor/assessments' },
        { label: 'Result' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading submission outcome..." />
      ) : !result ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 max-w-2xl space-y-4">
          <h2 className="font-display text-xl font-bold text-[#192448]">
            No submission outcome recorded
          </h2>
          <p className="text-sm text-[#737B91]">
            Official assessment results appear once a submission is received and evaluated by the server.
          </p>
          <LinkButton to="/contributor/assessments" variant="secondary" size="sm">
            Return to Assessment Centre
          </LinkButton>
        </div>
      ) : (
        <div className="max-w-3xl space-y-6">
          <Link
            to="/contributor/assessments"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#737B91] hover:text-[#192448]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Assessment Centre
          </Link>

          <section className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-mono-data text-[#737B91]">
                  Reference: {result.submissionReference}
                </div>
                <h2 className="font-display text-2xl font-extrabold text-[#192448] mt-1">
                  {result.assessmentTitle}
                </h2>
              </div>
              <StatusTag
                label={result.status.replace(/_/g, ' ')}
                tone={currentTone}
              />
            </div>

            <div className="rounded-xl bg-[#F0EBFF]/50 border border-[#7143EC]/20 p-4 flex items-start gap-3">
              <Info className="w-4.5 h-4.5 text-[#7143EC] shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm text-[#192448]">
                <div className="font-semibold">{result.officialOutcomeLabel}</div>
                {result.feedback && (
                  <p className="text-xs text-[#4C5570] leading-relaxed">{result.feedback}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-[#737B91]">Next Recommended Action</div>
                <div className="font-semibold text-[#192448] mt-1">
                  {result.nextRecommendedAction}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-[#737B91]">Evaluation Timestamp</div>
                <div className="font-semibold text-[#192448] mt-1">
                  {result.evaluatedAt
                    ? formatInternationalDate(result.evaluatedAt)
                    : 'Awaiting server grading'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <LinkButton to="/contributor/assessments" variant="primary" size="sm">
                <CheckCircle2 className="w-4 h-4" />
                Return to Assessment Centre
              </LinkButton>
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#192448]">
              Assessment Result States
            </h3>
            <div className="flex flex-wrap gap-2">
              {ALL_RESULT_STATES.map((s) => (
                <StatusTag key={s.status} label={s.label} tone={s.tone} />
              ))}
            </div>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
