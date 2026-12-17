import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ClipboardList, Clock } from 'lucide-react';
import { LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { TASK_FORMAT_LABELS } from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import { Task, TaskAssignment, TaskStatus } from '../../types/contributorPlatform';
import { formatCompensationModel } from '../../utils/formatters';

const TASK_STATUS_TABS: Array<{ value: TaskStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'available', label: 'Available' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'awaiting_review', label: 'Awaiting Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'revision_required', label: 'Revision Required' },
];

function toneForTaskStatus(status: TaskStatus): StatusTone {
  switch (status) {
    case 'approved':
      return 'success';
    case 'revision_required':
      return 'danger';
    case 'awaiting_review':
    case 'submitted':
      return 'lavender';
    case 'in_progress':
    case 'accepted':
      return 'info';
    default:
      return 'neutral';
  }
}

export function ContributorTasksPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Array<{ task: Task; assignment: TaskAssignment }>>([]);
  const [activeTab, setActiveTab] = useState<TaskStatus | 'all'>('all');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await adapter.tasks.listTasks();
        if (cancelled) return;
        setItems(res.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load task queue.');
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

  const filtered = useMemo(() => {
    if (activeTab === 'all') return items;
    return items.filter((item) => item.assignment.status === activeTab);
  }, [items, activeTab]);

  return (
    <ContributorShell
      title="Task Queue"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Tasks' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading assigned tasks..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#192448]">
                Contributor Tasks & Evaluation Exercises
              </h2>
              <p className="text-sm text-[#737B91] mt-1">
                Inspect task instructions and compensation disclosures prior to accepting, or resume work directly in the structured task workspace.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {TASK_STATUS_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setActiveTab(tab.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                    activeTab === tab.value
                      ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                      : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </section>

          {filtered.length === 0 ? (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-10 text-center space-y-3">
              <ClipboardList className="w-8 h-8 text-[#7143EC] mx-auto" />
              <h3 className="font-display text-lg font-bold text-[#192448]">
                {items.length === 0
                  ? 'No active tasks in your queue yet'
                  : 'No tasks match this status tab'}
              </h3>
              <p className="text-sm text-[#737B91] max-w-lg mx-auto">
                Tasks become available once you complete project qualification and guided training for an active project.
              </p>
              <div className="pt-2">
                <LinkButton to="/contributor/projects" variant="secondary" size="sm">
                  View My Projects
                </LinkButton>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filtered.map(({ task, assignment }) => (
                <article
                  key={task.id}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#7143EC]">
                        {TASK_FORMAT_LABELS[task.format]}
                      </span>
                      <div className="flex items-center gap-2">
                        {task.isPracticeExercise && (
                          <StatusTag label="Practice exercise" tone="lavender" />
                        )}
                        <StatusTag
                          label={assignment.status.replace(/_/g, ' ')}
                          tone={toneForTaskStatus(assignment.status)}
                        />
                      </div>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      {task.title}
                    </h3>

                    <div className="text-xs text-[#737B91] space-y-1">
                      <div>Project: {task.projectTitle}</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {task.estimatedMinutes
                            ? `Est. ${task.estimatedMinutes} min`
                            : 'Self-paced'}
                        </span>
                        <span>·</span>
                        <span>
                          {task.compensationRate !== null
                            ? `${task.currency} ${task.compensationRate}`
                            : 'Practice preview (non-payable)'}{' '}
                          ({formatCompensationModel(task.compensationModel)})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#ECECF5]">
                    <LinkButton
                      to={`/contributor/tasks/${task.id}`}
                      variant="secondary"
                      size="sm"
                    >
                      Instructions & Terms
                    </LinkButton>

                    <LinkButton
                      to={`/contributor/workspace/${task.id}`}
                      variant="primary"
                      size="sm"
                    >
                      Open Workspace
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
