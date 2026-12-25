import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { Project, ProjectQualification } from '../../types/contributorPlatform';
import { formatCompensationModel } from '../../utils/formatters';

export function ContributorProjectDetailPage() {
  const { projectId = '' } = useParams();
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [qualification, setQualification] = useState<ProjectQualification | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [pRes, qRes] = await Promise.all([
          adapter.projects.getProject(projectId),
          adapter.projects.getQualification(projectId),
        ]);
        if (cancelled) return;
        setProject(pRes.data || null);
        setQualification(qRes.data || null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load project.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter, projectId]);

  async function handleApply() {
    if (!project) return;
    setActionMsg(null);
    const res = await adapter.projects.applyToProject(project.id);
    if (!res.ok) {
      setActionMsg(res.error?.message || 'Applying requires a connected backend.');
      return;
    }
    if (res.data) {
      setProject(res.data);
      setActionMsg('Application status updated.');
      const qRes = await adapter.projects.getQualification(project.id);
      setQualification(qRes.data || null);
    }
  }

  return (
    <ContributorShell
      title={project?.title || 'Project Detail'}
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'My Projects', href: '/contributor/projects' },
        { label: 'Detail' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading project details..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : !project ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 max-w-2xl space-y-4">
          <h2 className="font-display text-xl font-bold text-[#192448]">
            Project not found
          </h2>
          <p className="text-sm text-[#737B91]">
            This project is not allocated to your contributor account or is unavailable in this environment.
          </p>
          <LinkButton to="/contributor/projects" variant="secondary" size="sm">
            Back to My Projects
          </LinkButton>
        </div>
      ) : (
        <div className="max-w-4xl space-y-6">
          <Link
            to="/contributor/projects"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#737B91] hover:text-[#192448]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to My Projects
          </Link>

          <section className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#7143EC]">
                {project.category}
              </span>
              <div className="flex items-center gap-2">
                {project.isPracticePreview && (
                  <StatusTag label="Practice preview" tone="lavender" />
                )}
                <StatusTag
                  label={project.status.replace(/_/g, ' ')}
                  tone={project.status === 'active' || project.status === 'qualified' ? 'success' : 'info'}
                />
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-2xl font-extrabold text-[#192448]">
                {project.title}
              </h2>
              <p className="text-[15px] text-[#737B91] leading-relaxed">
                {project.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-[#737B91]">Compensation Model</div>
                <div className="font-semibold text-[#192448] mt-1">
                  {formatCompensationModel(project.compensationModel)}
                  {project.compensationRate !== null
                    ? ` · ${project.currency} ${project.compensationRate}`
                    : ''}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-[#737B91]">Expected Duration</div>
                <div className="font-semibold text-[#192448] mt-1">
                  {project.expectedDuration || 'Ongoing'}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-[#737B91]">Time Commitment</div>
                <div className="font-semibold text-[#192448] mt-1">
                  {project.expectedTimeCommitment || 'Flexible'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  Eligibility & Qualification
                </h3>
                <ul className="space-y-1.5 text-sm text-[#4C5570]">
                  {project.eligibilityRequirements.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                      <span>{req}</span>
                    </li>
                  ))}
                  <li>
                    <span className="font-semibold text-[#192448]">Training completed:</span>{' '}
                    {qualification?.trainingCompleted ? 'Yes' : 'Required'}
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  Quality Expectations
                </h3>
                <ul className="space-y-1.5 text-sm text-[#4C5570]">
                  {project.qualityExpectations.map((q, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570]">
              <span className="font-semibold text-[#192448]">Project Terms: </span>
              {project.termsSummary}
            </div>

            {actionMsg && (
              <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/25 px-4 py-3 text-xs text-[#192448]">
                {actionMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <LinkButton
                to={`/contributor/projects/${project.id}/onboarding`}
                variant="primary"
                size="sm"
              >
                Open 10-Step Guided Training
                <ArrowRight className="w-4 h-4" />
              </LinkButton>

              {project.status === 'application_available' && (
                <Button variant="secondary" size="sm" onClick={handleApply}>
                  Submit Project Application
                </Button>
              )}

              <LinkButton to="/contributor/tasks" variant="secondary" size="sm">
                View Project Tasks
              </LinkButton>
            </div>
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
