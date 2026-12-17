import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { TASK_FORMAT_LABELS } from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import { Task, TaskAssignment } from '../../types/contributorPlatform';
import { formatCompensationModel } from '../../utils/formatters';

export function TaskDetailPage() {
  const { taskId = '' } = useParams();
  const navigate = useNavigate();
  const { adapter } = useContributorSession();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [assignment, setAssignment] = useState<TaskAssignment | null>(null);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await adapter.tasks.getTask(taskId);
        if (cancelled) return;
        setTask(res.data?.task || null);
        setAssignment(res.data?.assignment || null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load task detail.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter, taskId]);

  async function handleAcceptAndEnter() {
    if (!task) return;
    setAccepting(true);
    const res = await adapter.tasks.acceptTask(task.id);
    setAccepting(false);
    if (!res.ok) {
      setError(res.error?.message || 'Unable to accept task.');
      return;
    }
    if (res.data) setAssignment(res.data);
    navigate(`/contributor/workspace/${task.id}`);
  }

  return (
    <ContributorShell
      title={task?.title || 'Task Detail'}
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Tasks', href: '/contributor/tasks' },
        { label: 'Detail' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading task guidelines..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : !task ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 max-w-2xl space-y-4">
          <h2 className="font-display text-xl font-bold text-[#192448]">
            Task not found
          </h2>
          <p className="text-sm text-[#737B91]">
            This task is unavailable or has not been assigned to your queue.
          </p>
          <LinkButton to="/contributor/tasks" variant="secondary" size="sm">
            Back to Task Queue
          </LinkButton>
        </div>
      ) : (
        <div className="max-w-4xl space-y-6">
          <Link
            to="/contributor/tasks"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#737B91] hover:text-[#192448]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Task Queue
          </Link>

          <section className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#7143EC]">
                {TASK_FORMAT_LABELS[task.format]}
              </span>
              <div className="flex items-center gap-2">
                {task.isPracticeExercise && (
                  <StatusTag label="Practice exercise" tone="lavender" />
                )}
                {assignment && (
                  <StatusTag
                    label={assignment.status.replace(/_/g, ' ')}
                    tone={assignment.status === 'approved' ? 'success' : 'info'}
                  />
                )}
              </div>
            </div>

            <div>
              <h2 className="font-display text-2xl font-extrabold text-[#192448]">
                {task.title}
              </h2>
              <p className="text-sm text-[#737B91] mt-1">
                Project: {task.projectTitle}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-[#737B91]">Compensation Disclosure</div>
                <div className="font-semibold text-[#192448] mt-1">
                  {task.isPracticeExercise
                    ? 'Non-payable practice preview'
                    : task.compensationRate !== null
                      ? `${task.currency} ${task.compensationRate} (${formatCompensationModel(task.compensationModel)})`
                      : `Pending project schedule (${formatCompensationModel(task.compensationModel)})`}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-[#737B91]">Estimated Duration</div>
                <div className="font-semibold text-[#192448] mt-1">
                  {task.estimatedMinutes ? `${task.estimatedMinutes} minutes` : 'Flexible'}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-[#737B91]">Required Skills</div>
                <div className="font-semibold text-[#192448] mt-1">
                  {task.requiredSkills.join(', ')}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Task Instructions
              </h3>
              <ul className="space-y-1.5 text-sm text-[#4C5570]">
                {task.instructions.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
              <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
                <div className="flex items-center gap-1.5 font-semibold text-[#192448]">
                  <ShieldCheck className="w-4 h-4 text-[#7143EC]" />
                  Quality Criteria
                </div>
                <ul className="list-disc pl-5 text-xs text-[#4C5570] space-y-1">
                  {task.qualityCriteria.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
                <div className="font-semibold text-[#192448]">
                  Submission Expectations
                </div>
                <ul className="list-disc pl-5 text-xs text-[#4C5570] space-y-1">
                  {task.submissionExpectations.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {assignment?.status === 'available' ? (
                <Button variant="primary" onClick={handleAcceptAndEnter} disabled={accepting}>
                  {accepting ? 'Accepting...' : 'Accept Task & Open Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              ) : (
                <LinkButton
                  to={`/contributor/workspace/${task.id}`}
                  variant="primary"
                >
                  Enter Task Workspace
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              )}
            </div>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
