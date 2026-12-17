import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, FolderKanban } from 'lucide-react';
import { LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { Project, ProjectLifecycleStatus } from '../../types/contributorPlatform';
import { formatCompensationModel } from '../../utils/formatters';

const PROJECT_STATUSES: Array<{
  value: ProjectLifecycleStatus;
  label: string;
  tone: StatusTone;
}> = [
  { value: 'invited', label: 'Invited', tone: 'info' },
  { value: 'application_available', label: 'Application available', tone: 'info' },
  { value: 'applied', label: 'Applied', tone: 'lavender' },
  { value: 'under_review', label: 'Under review', tone: 'lavender' },
  { value: 'qualification_required', label: 'Qualification required', tone: 'warning' },
  { value: 'training_required', label: 'Training required', tone: 'warning' },
  { value: 'qualified', label: 'Qualified', tone: 'success' },
  { value: 'active', label: 'Active', tone: 'success' },
  { value: 'paused', label: 'Paused', tone: 'neutral' },
  { value: 'completed', label: 'Completed', tone: 'neutral' },
  { value: 'withdrawn', label: 'Withdrawn', tone: 'neutral' },
  { value: 'not_selected', label: 'Not selected', tone: 'danger' },
];

export function ContributorProjectsPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [statusFilter, setStatusFilter] = useState<ProjectLifecycleStatus | 'all'>('all');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await adapter.projects.listProjects();
        if (cancelled) return;
        setProjects(res.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load projects.');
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
    if (statusFilter === 'all') return projects;
    return projects.filter((p) => p.status === statusFilter);
  }, [projects, statusFilter]);

  function getTone(status: ProjectLifecycleStatus): StatusTone {
    return PROJECT_STATUSES.find((s) => s.value === status)?.tone || 'neutral';
  }

  return (
    <ContributorShell
      title="My Projects"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'My Projects' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading project allocations..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#192448]">
                Project Qualifications & Active Workstreams
              </h2>
              <p className="text-sm text-[#737B91] mt-1">
                Review invited or qualified projects, complete required project training modules, and inspect project-specific compensation and quality terms.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                  statusFilter === 'all'
                    ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                    : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
                }`}
              >
                All ({projects.length})
              </button>
              {PROJECT_STATUSES.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  onClick={() => setStatusFilter(st.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                    statusFilter === st.value
                      ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                      : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </section>

          {filtered.length === 0 ? (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-10 text-center space-y-3">
              <FolderKanban className="w-8 h-8 text-[#3B63F5] mx-auto" />
              <h3 className="font-display text-lg font-bold text-[#192448]">
                {projects.length === 0
                  ? 'No projects assigned yet'
                  : 'No projects in this status'}
              </h3>
              <p className="text-sm text-[#737B91] max-w-lg mx-auto">
                Projects appear here once you qualify through assessments or receive a project invitation.
              </p>
              <div className="pt-2">
                <LinkButton to="/contributor/opportunities" variant="secondary" size="sm">
                  Browse Open Opportunities
                </LinkButton>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filtered.map((proj) => (
                <article
                  key={proj.id}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#7143EC]">
                        {proj.category}
                      </span>
                      <div className="flex items-center gap-2">
                        {proj.isPracticePreview && (
                          <StatusTag label="Practice preview" tone="lavender" />
                        )}
                        <StatusTag
                          label={proj.status.replace(/_/g, ' ')}
                          tone={getTone(proj.status)}
                        />
                      </div>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      {proj.title}
                    </h3>

                    <p className="text-sm text-[#737B91] leading-relaxed">
                      {proj.description}
                    </p>

                    <div className="text-xs text-[#4C5570] space-y-1">
                      <div>
                        <span className="font-semibold text-[#192448]">Compensation:</span>{' '}
                        {proj.compensationRate !== null
                          ? `${proj.currency} ${proj.compensationRate}`
                          : 'Non-payable preview / disclosed prior to task acceptance'}{' '}
                        · {formatCompensationModel(proj.compensationModel)}
                      </div>
                      <div>
                        <span className="font-semibold text-[#192448]">Required skills:</span>{' '}
                        {proj.requiredSkills.join(' · ')}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#ECECF5]">
                    {proj.status === 'training_required' ? (
                      <LinkButton
                        to={`/contributor/projects/${proj.id}/onboarding`}
                        variant="primary"
                        size="sm"
                      >
                        Start Project Training
                        <ArrowRight className="w-4 h-4" />
                      </LinkButton>
                    ) : (
                      <LinkButton
                        to={`/contributor/projects/${proj.id}`}
                        variant="secondary"
                        size="sm"
                      >
                        Open Project Detail
                        <ArrowRight className="w-4 h-4" />
                      </LinkButton>
                    )}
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
