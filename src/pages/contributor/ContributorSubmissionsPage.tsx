import React, { useEffect, useState } from 'react';
import { ArrowRight, Briefcase } from 'lucide-react';
import { LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { TaskSubmission } from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';

function toneForSubmission(status: TaskSubmission['status']): StatusTone {
  switch (status) {
    case 'approved':
      return 'success';
    case 'revision_required':
      return 'danger';
    case 'awaiting_review':
    case 'submitted':
      return 'lavender';
    default:
      return 'neutral';
  }
}

export function ContributorSubmissionsPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await adapter.submissions.listSubmissions();
        if (cancelled) return;
        setSubmissions(res.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load submissions.');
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

  return (
    <ContributorShell
      title="Task Submissions"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Submissions' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading submission history..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : submissions.length === 0 ? (
        <section className="rounded-2xl bg-white border border-[#ECECF5] p-10 text-center space-y-3">
          <Briefcase className="w-8 h-8 text-[#7143EC] mx-auto" />
          <h2 className="font-display text-lg font-bold text-[#192448]">
            No task submissions recorded yet
          </h2>
          <p className="text-sm text-[#737B91] max-w-lg mx-auto">
            Drafts and submitted task deliverables appear here with their submission reference IDs and reviewer feedback.
          </p>
          <div className="pt-2">
            <LinkButton to="/contributor/tasks" variant="secondary" size="sm">
              Open Task Queue
            </LinkButton>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {submissions.map((sub) => (
            <article
              key={sub.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono-data text-[#737B91]">
                    {sub.submissionReference} · {sub.projectTitle}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#192448] mt-0.5">
                    {sub.taskTitle}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {sub.isPracticeExercise && (
                    <StatusTag label="Practice preview" tone="lavender" />
                  )}
                  <StatusTag
                    label={sub.status.replace(/_/g, ' ')}
                    tone={toneForSubmission(sub.status)}
                  />
                </div>
              </div>

              {sub.reviewerFeedback && (
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570]">
                  <span className="font-semibold text-[#192448]">Review note: </span>
                  {sub.reviewerFeedback}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECECF5] text-xs text-[#737B91]">
                <span>
                  Updated {formatInternationalDate(sub.updatedAt)}
                </span>
                <LinkButton
                  to={`/contributor/workspace/${sub.taskId}`}
                  variant="secondary"
                  size="sm"
                >
                  Open in Workspace
                  <ArrowRight className="w-3.5 h-3.5" />
                </LinkButton>
              </div>
            </article>
          ))}
        </div>
      )}
    </ContributorShell>
  );
}
