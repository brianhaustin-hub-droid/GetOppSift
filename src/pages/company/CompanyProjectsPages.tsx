import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, FolderKanban, Layers, PlusCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import { CompanyProject, CompanyTaskBatch, ContributorMatchCandidate } from '../../types/platformExtended';

const PROJECT_STATUS_ACTIONS: Record<string, Array<{ to: CompanyProject['status']; label: string }>> = {
  draft: [{ to: 'submitted', label: 'Submit for Review' }],
  submitted: [{ to: 'draft', label: 'Withdraw to Draft' }],
  active: [{ to: 'paused', label: 'Pause Project' }],
  paused: [{ to: 'active', label: 'Resume Project' }],
};

const PROJECT_WORKFLOW_STAGES = [
  '1. Draft',
  '2. Submitted for Review',
  '3. Guidelines & Calibration',
  '4. Onboarding Contributors',
  '5. Active Production',
  '6. First-Pass QA',
  '7. Consensus / Escalation',
  '8. Revision Cycle',
  '9. Final Deliverable Export',
  '10. Completed & Reconciled',
];

function stageIndexForProject(project: CompanyProject): number {
  switch (project.status) {
    case 'draft':
      return 0;
    case 'submitted':
      return 1;
    case 'under_review':
      return 2;
    case 'active':
      return 4;
    case 'paused':
      return 5;
    case 'completed':
      return 9;
    default:
      return 0;
  }
}

export function CompanyProjectsListPage() {
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<CompanyProject[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ projects: CompanyProject[] }>(
        '/api/v1/companies/projects',
        { token: sessionToken },
      );
      if (!cancelled) {
        setProjects(res.data?.projects || []);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  return (
    <CompanyShell
      title="Company Projects"
      breadcrumbs={[{ label: 'Company', href: '/company/dashboard' }, { label: 'Projects' }]}
      actions={
        <LinkButton to="/company/projects/new" variant="primary" size="sm">
          <PlusCircle className="w-4 h-4" />
          New Project Studio
        </LinkButton>
      }
    >
      {loading ? (
        <LoadingState label="Loading organization projects..." />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-6 h-6" />}
          title="No projects configured yet"
          description="Use the 11-step Project Creation Studio to define AI evaluation workflows, quality sampling, and contributor eligibility."
          action={
            <LinkButton to="/company/projects/new" variant="primary" size="sm">
              Launch Project Creation Studio
            </LinkButton>
          }
        />
      ) : (
        <div className="space-y-4">
          {projects.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-[#192448]">{p.title}</h2>
                  <StatusTag label={p.status.replace(/_/g, ' ')} tone="lavender" />
                </div>
                <p className="text-sm text-[#737B91] max-w-2xl">{p.shortDescription}</p>
                <div className="text-xs text-[#4C5570]">
                  {p.workflowType} · {p.domains.join(', ')} · {p.qualityMode.replace(/_/g, ' ')} ({p.samplingPercentage}% sampling)
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <LinkButton to={`/company/workspace/${p.id}`} variant="secondary" size="sm">
                  Workspace &amp; Stages
                </LinkButton>
                <LinkButton to={`/company/projects/${p.id}`} variant="primary" size="sm">
                  Inspect Project
                  <ArrowRight className="w-3.5 h-3.5" />
                </LinkButton>
              </div>
            </div>
          ))}
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyProjectDetailPage({
  mode = 'detail',
}: {
  mode?: 'detail' | 'edit' | 'settings';
}) {
  const { projectId = '' } = useParams();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [project, setProject] = useState<CompanyProject | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editQualityMode, setEditQualityMode] =
    useState<CompanyProject['qualityMode']>('double_review');
  const [editSamplingPct, setEditSamplingPct] = useState(25);
  const [editVisibility, setEditVisibility] =
    useState<CompanyProject['visibility']>('public');
  const [statusSaving, setStatusSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ projects: CompanyProject[] }>(
        '/api/v1/companies/projects',
        { token: sessionToken },
      );
      if (!cancelled) {
        const found = (res.data?.projects || []).find((p) => p.id === projectId) || null;
        setProject(found);
        if (found) {
          setEditTitle(found.title);
          setEditDesc(found.shortDescription);
          setEditQualityMode(found.qualityMode);
          setEditSamplingPct(found.samplingPercentage);
          setEditVisibility(found.visibility);
        }
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, projectId]);

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSaving(true);
    const res = await platformApiFetch<{ project: CompanyProject }>(
      `/api/v1/companies/projects/${project.id}`,
      {
        method: 'PATCH',
        token: sessionToken,
        body: {
          title: editTitle,
          shortDescription: editDesc,
          qualityMode: editQualityMode,
          samplingPercentage: Number(editSamplingPct),
          visibility: editVisibility,
        },
      },
    );
    setSaving(false);
    if (res.ok && res.data?.project) {
      setProject(res.data.project);
      pushToast({ tone: 'success', title: 'Project configuration saved' });
    } else {
      pushToast({
        tone: 'error',
        title: 'Unable to update project',
        description: res.error?.message,
      });
    }
  };

  const handleStatusChange = async (nextStatus: CompanyProject['status']) => {
    if (!project) return;
    setStatusSaving(true);
    const res = await platformApiFetch<{ project: CompanyProject }>(
      `/api/v1/companies/projects/${project.id}`,
      {
        method: 'PATCH',
        token: sessionToken,
        body: { status: nextStatus },
      },
    );
    setStatusSaving(false);
    if (res.ok && res.data?.project) {
      setProject(res.data.project);
      pushToast({
        tone: 'success',
        title: 'Project status updated',
        description: `Status is now ${res.data.project.status.replace(/_/g, ' ')}.`,
      });
    } else {
      pushToast({
        tone: 'error',
        title: 'Status update failed',
        description: res.error?.message,
      });
    }
  };

  return (
    <CompanyShell
      title={
        mode === 'edit'
          ? 'Edit Project Specification'
          : mode === 'settings'
            ? 'Project Governance Settings'
            : project?.title || 'Project Details'
      }
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Projects', href: '/company/projects' },
        { label: project?.title || projectId },
      ]}
      actions={
        project ? (
          <div className="flex flex-wrap gap-2">
            {mode === 'detail' && (
              <LinkButton to={`/company/projects/${project.id}/edit`} variant="secondary" size="sm">
                Edit Specification
              </LinkButton>
            )}
            <LinkButton to={`/company/workspace/${project.id}`} variant="secondary" size="sm">
              Open Project Workspace
            </LinkButton>
            <LinkButton to={`/company/quality/${project.id}`} variant="primary" size="sm">
              QA Reviews
            </LinkButton>
          </div>
        ) : undefined
      }
    >
      {loading ? (
        <LoadingState label="Loading project specification..." />
      ) : !project ? (
        <EmptyState
          icon={<FolderKanban className="w-6 h-6" />}
          title="Project not found"
          description="The requested project was not found inside your organization workspace."
        />
      ) : (
        <div className="space-y-6">
          {(mode === 'edit' || mode === 'settings') && (
            <form
              onSubmit={handleSaveProject}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  {mode === 'settings' ? 'Governance & Quality Settings' : 'Update Project Details'}
                </h2>
                <StatusTag label={project.status.replace(/_/g, ' ')} tone="lavender" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4C5570] mb-1">
                    Project Title
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-sm text-[#192448]"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-[#4C5570] mb-1">
                    Current Lifecycle Status
                  </span>
                  <div className="px-3 py-2 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] text-sm text-[#192448] flex items-center justify-between gap-2">
                    <span>{project.status.replace(/_/g, ' ')}</span>
                    <StatusTag label={project.status.replace(/_/g, ' ')} tone="lavender" />
                  </div>
                  <p className="text-[11px] text-[#737B91] mt-1">
                    Use the lifecycle actions on the project overview to change status.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4C5570] mb-1">
                  Short Description &amp; Acceptance Criteria
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-sm text-[#192448]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4C5570] mb-1">
                    Quality Review Mode
                  </label>
                  <select
                    value={editQualityMode}
                    onChange={(e) =>
                      setEditQualityMode(e.target.value as CompanyProject['qualityMode'])
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-sm text-[#192448] bg-white"
                  >
                    <option value="single_review">Single Review</option>
                    <option value="double_review">Double Review</option>
                    <option value="consensus">Consensus Review</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4C5570] mb-1">
                    QA Sampling (%)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={editSamplingPct}
                    onChange={(e) => setEditSamplingPct(Number(e.target.value) || 25)}
                    className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-sm text-[#192448]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4C5570] mb-1">
                    Talent Visibility
                  </label>
                  <select
                    value={editVisibility}
                    onChange={(e) =>
                      setEditVisibility(e.target.value as CompanyProject['visibility'])
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-sm text-[#192448] bg-white"
                  >
                    <option value="public">Public Eligible Contributors</option>
                    <option value="qualified_pool">Qualified Pool</option>
                    <option value="invite_only">Invite Only</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <LinkButton to={`/company/projects/${project.id}`} variant="secondary" size="sm">
                  Back to Overview
                </LinkButton>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl oppsift-primary-gradient text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-[#3B63F5]">{project.workflowType}</span>
                <h2 className="font-display text-xl font-bold text-[#192448]">{project.title}</h2>
              </div>
              <StatusTag label={project.status.replace(/_/g, ' ')} tone="lavender" />
            </div>
            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#4C5570]">
                <span className="font-semibold text-[#192448]">Lifecycle status: </span>
                {project.status.replace(/_/g, ' ')}
              </div>
              {(PROJECT_STATUS_ACTIONS[project.status] || []).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {(PROJECT_STATUS_ACTIONS[project.status] || []).map((action) => (
                    <Button
                      key={action.to}
                      variant={action.to === 'submitted' ? 'primary' : 'secondary'}
                      size="sm"
                      loading={statusSaving}
                      onClick={() => void handleStatusChange(action.to)}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-[#737B91]">
                  This status is managed by OppSift operations review.
                </span>
              )}
            </div>
            <p className="text-sm text-[#4C5570] leading-relaxed">{project.shortDescription}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#ECECF5] text-xs">
              <div>
                <span className="text-[#737B91] block">Required Skills</span>
                <span className="font-semibold text-[#192448]">
                  {project.requiredSkills.join(', ') || 'None specified'}
                </span>
              </div>
              <div>
                <span className="text-[#737B91] block">Quality Control Mode</span>
                <span className="font-semibold text-[#192448]">
                  {project.qualityMode.replace(/_/g, ' ')} ({project.samplingPercentage}%)
                </span>
              </div>
              <div>
                <span className="text-[#737B91] block">Compensation Model</span>
                <span className="font-semibold text-[#192448]">
                  {project.compensationModel.replace(/_/g, ' ')} · {project.currency}{' '}
                  {project.rateAmount ?? 'TBD'}
                </span>
              </div>
              <div>
                <span className="text-[#737B91] block">Calculated Cap</span>
                <span className="font-semibold text-[#192448]">
                  {project.calculatedBudgetCap !== null
                    ? `${project.currency} ${project.calculatedBudgetCap.toLocaleString()}`
                    : 'Not fixed'}
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#192448]">
              Rubric Criteria &amp; Milestones
            </h3>
            <div className="flex flex-wrap gap-2">
              {project.rubricCriteria.map((c) => (
                <StatusTag key={c} label={c} tone="info" />
              ))}
            </div>
            <div className="space-y-2 pt-2">
              {project.milestones.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#192448]">{m.title}</div>
                    <div className="text-[#737B91]">{m.deliverableSummary} · Due {m.dueDate}</div>
                  </div>
                  <StatusTag label={m.status} tone="neutral" />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyWorkspaceAndTasksPage({
  view = 'workspace',
}: {
  view?: 'workspace' | 'tasks' | 'deliverables';
}) {
  const { projectId } = useParams();
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const { pushToast } = useToast();
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [batches, setBatches] = useState<CompanyTaskBatch[]>([]);
  const [tasks, setTasks] = useState<Array<{ id: string; projectId: string; batchId: string | null; title: string; status: string; requiredSkills: string[] }>>([]);
  const [batchTitle, setBatchTitle] = useState('');
  const [batchItems, setBatchItems] = useState(10);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskBatchId, setTaskBatchId] = useState('');
  const [taskInstructions, setTaskInstructions] = useState('');
  const [taskSkills, setTaskSkills] = useState('');
  const [taskDeadline, setTaskDeadline] = useState('');
  const [taskEstimatedMinutes, setTaskEstimatedMinutes] = useState('');
  const [saving, setSaving] = useState(false);
  const [workspaceProjectId, setWorkspaceProjectId] = useState('');

  // contributor assignment
  const [assignTaskId, setAssignTaskId] = useState<string | null>(null);
  const [assignSearch, setAssignSearch] = useState('');
  const [assignCandidates, setAssignCandidates] = useState<ContributorMatchCandidate[]>([]);
  const [assignContributorId, setAssignContributorId] = useState('');
  const [assignLoading, setAssignLoading] = useState(false);

  // edit task
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  async function load() {
    setLoading(true);
    const [projRes, workRes, tasksRes] = await Promise.all([
      platformApiFetch<{ projects: CompanyProject[] }>('/api/v1/companies/projects', {
        token: sessionToken,
      }),
      platformApiFetch<{ batches: CompanyTaskBatch[] }>('/api/v1/companies/workspace', {
        token: sessionToken,
      }),
      platformApiFetch<{ tasks: Array<{ id: string; projectId: string; batchId: string | null; title: string; status: string; requiredSkills: string[] }> }>('/api/v1/companies/tasks', { token: sessionToken }),
    ]);
    const loadedProjects = projRes.data?.projects || [];
    setProjects(loadedProjects);
    setWorkspaceProjectId((prev) => prev || projectId || loadedProjects[0]?.id || '');
    setBatches(workRes.data?.batches || []);
    setTasks(tasksRes.data?.tasks || []);
    setLoading(false);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);

  async function handleCreateBatch(e: React.FormEvent, projectId: string) {
    e.preventDefault();
    if (batchTitle.trim().length < 3) return;
    setSaving(true);
    const res = await platformApiFetch<{ batch: CompanyTaskBatch }>('/api/v1/companies/tasks/batches', {
      method: 'POST',
      token: sessionToken,
      body: { projectId, title: batchTitle.trim(), totalItems: batchItems },
    });
    setSaving(false);
    if (res.ok && res.data?.batch) {
      pushToast({ tone: 'success', title: 'Task batch created' });
      setBatchTitle('');
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Unable to create task batch', description: res.error?.message });
    }
  }

  async function handleCreateTask(e: React.FormEvent, projectId: string) {
    e.preventDefault();
    if (taskTitle.trim().length < 3) return;
    setSaving(true);
    const instructions = taskInstructions.trim() ? [taskInstructions.trim()] : [];
    const skills = taskSkills.split(',').map((s) => s.trim()).filter(Boolean);
    const res = await platformApiFetch<{ task: { id: string } }>('/api/v1/companies/tasks', {
      method: 'POST',
      token: sessionToken,
      body: {
        projectId,
        batchId: taskBatchId || null,
        title: taskTitle.trim(),
        instructions,
        requiredSkills: skills,
        deadlineAt: taskDeadline ? new Date(taskDeadline).toISOString() : null,
        estimatedMinutes: taskEstimatedMinutes ? Number(taskEstimatedMinutes) : null,
      },
    });
    setSaving(false);
    if (res.ok && res.data?.task) {
      pushToast({ tone: 'success', title: 'Draft task created' });
      setTaskTitle('');
      setTaskInstructions('');
      setTaskSkills('');
      setTaskDeadline('');
      setTaskEstimatedMinutes('');
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Unable to create task', description: res.error?.message });
    }
  }

  async function handleAssignContributor(taskId: string) {
    if (!assignContributorId) return;
    setAssignLoading(true);
    const res = await platformApiFetch('/api/v1/companies/tasks/' + taskId + '/assign', {
      method: 'POST',
      token: sessionToken,
      body: { contributorId: assignContributorId },
    });
    setAssignLoading(false);
    if (res.ok) {
      pushToast({ tone: 'success', title: 'Contributor assigned' });
      setAssignTaskId(null);
      setAssignContributorId('');
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Assignment failed', description: res.error?.message });
    }
  }

  async function openAssign(taskId: string, projectId: string, searchQuery = '') {
    setAssignTaskId(taskId);
    setAssignContributorId('');
    setAssignSearch(searchQuery);
    const query = searchQuery.trim() ? '&q=' + encodeURIComponent(searchQuery.trim()) : '';
    const res = await platformApiFetch<{ candidates: ContributorMatchCandidate[] }>(
      '/api/v1/companies/talent?projectId=' + projectId + query,
      { token: sessionToken },
    );
    setAssignCandidates(res.data?.candidates || []);
  }

  async function handleEditTask(taskId: string) {
    if (editTitle.trim().length < 3) return;
    const res = await platformApiFetch('/api/v1/companies/tasks/' + taskId, {
      method: 'PATCH',
      token: sessionToken,
      body: { title: editTitle.trim() },
    });
    if (res.ok) {
      pushToast({ tone: 'success', title: 'Task updated' });
      setEditingTaskId(null);
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Task update failed', description: res.error?.message });
    }
  }

  async function updateTaskStatus(taskId: string, status: 'published' | 'archived') {
    const res = await platformApiFetch('/api/v1/companies/tasks/' + taskId, {
      method: 'PATCH',
      token: sessionToken,
      body: { status },
    });
    if (res.ok) {
      pushToast({ tone: 'success', title: `Task ${status}` });
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Task update failed', description: res.error?.message });
    }
  }

  const selectedProject =
    projects.find((p) => p.id === projectId) ||
    projects.find((p) => p.id === workspaceProjectId) ||
    projects[0] ||
    null;
  const projectInactive =
    selectedProject?.status === 'archived' || selectedProject?.status === 'completed';

  const activeStageIdx = selectedProject ? stageIndexForProject(selectedProject) : 0;

  return (
    <CompanyShell
      title={
        view === 'deliverables'
          ? 'Deliverables & Sign-Off'
          : view === 'tasks'
            ? 'Task Allocation & Batches'
            : 'Project Workflow Workspace'
      }
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: view === 'deliverables' ? 'Deliverables' : 'Workspace' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading project workflow workspace..." />
      ) : !selectedProject ? (
        <EmptyState
          icon={<Layers className="w-6 h-6" />}
          title="No active project workspace"
          description="Create a project first to inspect workflow stages, task batches, and deliverable queues."
          action={
            <LinkButton to="/company/projects/new" variant="primary" size="sm">
              Create Project
            </LinkButton>
          }
        />
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-[#3B63F5]">
                  10-Stage Operational Lifecycle
                </span>
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  {selectedProject.title}
                </h2>
              </div>
              <StatusTag label={selectedProject.status.replace(/_/g, ' ')} tone="lavender" />
            </div>
            <label className="block max-w-md space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Select Project Workspace</span>
              <select
                aria-label="Select project workspace"
                value={selectedProject.id}
                onChange={(e) => setWorkspaceProjectId(e.target.value)}
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.status.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {PROJECT_WORKFLOW_STAGES.map((label, idx) => {
                const reached = idx <= activeStageIdx;
                return (
                  <div
                    key={label}
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      reached
                        ? 'bg-[#F0EBFF]/60 border-[#7143EC]/30 text-[#192448] font-semibold'
                        : 'bg-[#F8F8FF] border-[#ECECF5] text-[#737B91]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>{label}</span>
                      {reached && <CheckCircle2 className="w-3.5 h-3.5 text-[#7143EC] shrink-0" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Task Batches &amp; Deliverable Progress
              </h3>
              <Link to="/company/quality" className="text-xs font-semibold text-[#3B63F5] hover:underline">
                Review Deliverables in QA
              </Link>
            </div>
            {batches.length === 0 ? (
              <p className="text-sm text-[#737B91]">No task batches generated for this project yet.</p>
            ) : (
              <div className="space-y-3">
                {batches.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#192448]">{b.title}</div>
                      <div className="text-xs text-[#737B91]">
                        {b.completedItems} completed · {b.inReviewItems} in QA · {b.totalItems} total items
                      </div>
                    </div>
                    <StatusTag label={b.status.replace(/_/g, ' ')} tone="info" />
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={(e) => handleCreateBatch(e, selectedProject.id)} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex flex-col sm:flex-row gap-2 sm:items-end">
              <label className="flex-1 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">New Task Batch</span>
                <input type="text" required minLength={3} value={batchTitle} onChange={(e) => setBatchTitle(e.target.value)} placeholder="Batch title" className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs" />
              </label>
              <label className="w-28 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Items</span>
                <input type="number" min={0} value={batchItems} onChange={(e) => setBatchItems(Math.max(0, Number(e.target.value) || 0))} className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs" />
              </label>
              <Button type="submit" variant="secondary" size="sm" loading={saving}>Create Batch</Button>
            </form>
          </section>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#192448]">Task Authoring &amp; Publishing</h3>
            {projectInactive && (
              <div
                role="status"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570]"
              >
                Task creation is not available for archived or completed projects. Select an active
                project workspace to author tasks.
              </div>
            )}
            {!projectInactive && (
            <form onSubmit={(e) => handleCreateTask(e, selectedProject.id)} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <label className="sm:col-span-4 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Draft Task Title</span>
                <input type="text" required minLength={3} value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Task title" className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs" />
              </label>
              <label className="sm:col-span-4 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Batch</span>
                <select value={taskBatchId} onChange={(e) => setTaskBatchId(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs">
                  <option value="">First batch</option>
                  {batches.filter((b) => b.projectId === selectedProject.id).map((b) => (<option key={b.id} value={b.id}>{b.title}</option>))}
                </select>
              </label>
              <label className="sm:col-span-4 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Deadline</span>
                <input type="date" value={taskDeadline} onChange={(e) => setTaskDeadline(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs" />
              </label>
              <label className="sm:col-span-6 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Instructions</span>
                <textarea value={taskInstructions} onChange={(e) => setTaskInstructions(e.target.value)} placeholder="Task instructions" className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs min-h-[60px]" />
              </label>
              <label className="sm:col-span-3 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Required Skills (comma)</span>
                <input type="text" value={taskSkills} onChange={(e) => setTaskSkills(e.target.value)} placeholder="skill a, skill b" className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs" />
              </label>
              <label className="sm:col-span-3 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Est. Minutes</span>
                <input type="number" min={1} value={taskEstimatedMinutes} onChange={(e) => setTaskEstimatedMinutes(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs" />
              </label>
              <Button type="submit" variant="primary" size="sm" loading={saving} className="sm:col-span-12">Add Draft Task</Button>
            </form>
            )}
            {tasks.filter((t) => t.projectId === selectedProject.id).length === 0 ? (
              <p className="text-sm text-[#737B91]">No tasks authored for this project yet.</p>
            ) : (
              <div className="space-y-2">
                {tasks.filter((t) => t.projectId === selectedProject.id).map((t) => (
                  <div key={t.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {editingTaskId === t.id ? (
                          <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="rounded-xl border border-[#ECECF5] bg-white px-2 py-1 text-xs" />
                        ) : (
                          <div className="text-sm font-bold text-[#192448]">{t.title}</div>
                        )}
                        <StatusTag label={t.status} tone="lavender" />
                      </div>
                      <div className="flex gap-2">
                        {editingTaskId === t.id ? (
                          <>
                            <Button variant="primary" size="sm" onClick={() => handleEditTask(t.id)}>Save</Button>
                            <Button variant="secondary" size="sm" onClick={() => setEditingTaskId(null)}>Cancel</Button>
                          </>
                        ) : (
                          <Button variant="secondary" size="sm" onClick={() => { setEditingTaskId(t.id); setEditTitle(t.title); }}>Edit</Button>
                        )}
                        {t.status === 'draft' && (<Button variant="primary" size="sm" onClick={() => updateTaskStatus(t.id, 'published')}>Publish</Button>)}
                        {t.status !== 'archived' && (<Button variant="secondary" size="sm" onClick={() => updateTaskStatus(t.id, 'archived')}>Archive</Button>)}
                        {t.status === 'published' && (
                          <Button variant="secondary" size="sm" onClick={() => { setAssignSearch(''); void openAssign(t.id, t.projectId, ''); }}>Assign Contributor</Button>
                        )}
                      </div>
                    </div>
                    {assignTaskId === t.id && (
                      <div className="rounded-xl bg-white border border-[#ECECF5] p-3 space-y-2">
                        <div className="flex gap-2">
                          <input value={assignSearch} onChange={(e) => setAssignSearch(e.target.value)} placeholder="Search contributors" className="flex-1 rounded-xl border border-[#ECECF5] px-2 py-1 text-xs" />
                          <Button variant="secondary" size="sm" onClick={() => void openAssign(t.id, t.projectId, assignSearch)}>Search</Button>
                        </div>
                        <select value={assignContributorId} onChange={(e) => setAssignContributorId(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-white px-2 py-1 text-xs">
                          <option value="">Select contributor</option>
                          {assignCandidates.map((c) => (<option key={c.uid} value={c.uid}>{c.displayName} — {c.skills.join(', ')}</option>))}
                        </select>
                        <div className="flex gap-2">
                          <Button variant="primary" size="sm" loading={assignLoading} onClick={() => handleAssignContributor(t.id)}>Assign</Button>
                          <Button variant="secondary" size="sm" onClick={() => setAssignTaskId(null)}>Cancel</Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </CompanyShell>
  );
}
