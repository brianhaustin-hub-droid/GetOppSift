import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Briefcase,
  Building2,
  CheckSquare,
  Clock,
  Database,
  FolderKanban,
  HelpCircle,
  Mail,
  PlusCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LinkButton } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { platformApiFetch } from '../../services/platformApi';
import {
  CompanyDataset,
  CompanyInvitationRecord,
  CompanyNotificationItem,
  CompanyOrganization,
  CompanyProject,
  CompanyQAReviewItem,
} from '../../types/platformExtended';

interface CompanyTaskSummary {
  id: string;
  projectId: string;
  batchId: string | null;
  title: string;
  status: string;
  requiredSkills: string[];
}

interface CompanyAssignmentSummary {
  id: string;
  taskId: string;
  contributorUid: string;
  status: string;
  updatedAt: string;
}

interface CompanySubmissionSummary {
  id: string;
  taskId: string;
  contributorUid: string;
  submissionReference: string;
  status: string;
  updatedAt: string;
}

export function CompanyDashboardPage() {
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [org, setOrg] = useState<CompanyOrganization | null>(null);
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [qaReviews, setQaReviews] = useState<CompanyQAReviewItem[]>([]);
  const [datasets, setDatasets] = useState<CompanyDataset[]>([]);
  const [notifications, setNotifications] = useState<CompanyNotificationItem[]>([]);
  const [invitations, setInvitations] = useState<CompanyInvitationRecord[]>([]);
  const [tasks, setTasks] = useState<CompanyTaskSummary[]>([]);
  const [assignments, setAssignments] = useState<CompanyAssignmentSummary[]>([]);
  const [submissions, setSubmissions] = useState<CompanySubmissionSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const [orgRes, projRes, workRes, dsRes, notifRes, invRes] = await Promise.all([
        platformApiFetch<{ organization: CompanyOrganization }>('/api/v1/companies/organization', {
          token: sessionToken,
        }),
        platformApiFetch<{ projects: CompanyProject[] }>('/api/v1/companies/projects', {
          token: sessionToken,
        }),
        platformApiFetch<{
          qaReviews?: CompanyQAReviewItem[];
          tasks?: CompanyTaskSummary[];
          assignments?: CompanyAssignmentSummary[];
          submissions?: CompanySubmissionSummary[];
        }>('/api/v1/companies/workspace', { token: sessionToken }),
        platformApiFetch<{ datasets: CompanyDataset[] }>('/api/v1/companies/datasets', {
          token: sessionToken,
        }),
        platformApiFetch<{ notifications: CompanyNotificationItem[] }>(
          '/api/v1/companies/notifications',
          { token: sessionToken },
        ),
        platformApiFetch<{ invitations: CompanyInvitationRecord[] }>(
          '/api/v1/companies/invitations',
          { token: sessionToken },
        ),
      ]);
      if (cancelled) return;
      if (!orgRes.ok || !orgRes.data) {
        setError(orgRes.error?.message || 'Unable to load company dashboard.');
        setLoading(false);
        return;
      }
      setOrg(orgRes.data.organization);
      setProjects(projRes.data?.projects || []);
      setQaReviews(workRes.data?.qaReviews || []);
      setTasks(workRes.data?.tasks || []);
      setAssignments(workRes.data?.assignments || []);
      setSubmissions(workRes.data?.submissions || []);
      setDatasets(dsRes.data?.datasets || []);
      setNotifications(notifRes.data?.notifications || []);
      setInvitations(invRes.data?.invitations || []);
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, reloadKey]);

  const activeProjects = projects.filter((p) => p.status === 'active').length;
  const draftProjects = projects.filter((p) => p.status === 'draft').length;
  const pendingReviews = qaReviews.filter((r) => r.status === 'pending_review');
  const approvedDeliverables = qaReviews.filter((r) => r.status === 'approved').length;
  const tasksInProgress = assignments.filter((a) => a.status === 'accepted' || a.status === 'in_progress').length;
  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const pendingInvitations = invitations.filter((inv) => inv.status === 'sent');

  const recentActivity = [
    ...projects.map((p) => ({
      key: `proj-${p.id}`,
      title: p.title,
      detail: `Project · ${p.status.replace(/_/g, ' ')}`,
      at: p.updatedAt,
      to: `/company/projects/${p.id}`,
    })),
    ...qaReviews.map((r) => ({
      key: `qa-${r.id}`,
      title: r.taskTitle,
      detail: `Submission ${r.submissionReference} · ${r.status.replace(/_/g, ' ')}`,
      at: r.submittedAt,
      to: '/company/quality',
    })),
    ...submissions.map((s) => ({
      key: `sub-${s.id}`,
      title: s.submissionReference,
      detail: `Contributor submission · ${s.status.replace(/_/g, ' ')}`,
      at: s.updatedAt,
      to: '/company/quality',
    })),
  ]
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, 6);

  const hasPendingActions =
    !org?.onboardingCompleted ||
    pendingReviews.length > 0 ||
    draftProjects > 0 ||
    pendingInvitations.length > 0;

  return (
    <CompanyShell
      title="Company Overview"
      breadcrumbs={[{ label: 'Company', href: '/company/dashboard' }, { label: 'Overview' }]}
      subtitle="Manage organization verification, AI project pipelines, qualified contributor discovery, rubric quality reviews, and billing readiness."
      actions={
        <>
          <LinkButton to="/company/talent" variant="secondary" size="sm">
            Discover Talent
          </LinkButton>
          <LinkButton to="/company/projects/new" variant="primary" size="sm">
            <PlusCircle className="w-4 h-4" />
            Launch Project Studio
          </LinkButton>
        </>
      }
    >
      {loading ? (
        <LoadingState label="Loading organization workspace..." />
      ) : error ? (
        <div className="space-y-3">
          <ErrorState message={error} />
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="px-4 py-2 rounded-xl border border-[#ECECF5] bg-white text-xs font-semibold text-[#192448]"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Organization Status Banner */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#F0EBFF] text-[#7143EC] inline-flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    {org?.name || 'Organization Workspace'}
                  </h2>
                  <StatusTag
                    label={`Verification: ${(org?.verificationStatus || 'unverified').replace(/_/g, ' ')}`}
                    tone={org?.verificationStatus === 'verified' ? 'success' : 'lavender'}
                  />
                </div>
                <p className="text-xs text-[#737B91]">
                  {org?.onboardingCompleted
                    ? `Onboarding complete · Billing currency ${org.billingCurrency} · Primary representative: ${org.primaryRepresentative}`
                    : `Onboarding step ${org?.onboardingStep || 1} of 10 · Complete onboarding before publishing live contributor batches.`}
                </p>
              </div>
            </div>
            <LinkButton to="/company/onboarding" variant="secondary" size="sm">
              {org?.onboardingCompleted ? 'Inspect Onboarding' : 'Continue Onboarding'}
            </LinkButton>
          </section>

          {/* Pending Company Actions */}
          {hasPendingActions && (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#192448]">Pending Company Actions</h2>
              <div className="flex flex-wrap gap-2 text-xs">
                {!org?.onboardingCompleted && (
                  <Link
                    to="/company/onboarding"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F0EBFF] border border-[#7143EC]/25 px-3 py-2 font-semibold text-[#7143EC]"
                  >
                    Finish organization onboarding <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                {draftProjects > 0 && (
                  <Link
                    to="/company/projects"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 font-semibold text-[#192448]"
                  >
                    {draftProjects} draft project{draftProjects === 1 ? '' : 's'} to submit
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                {pendingReviews.length > 0 && (
                  <Link
                    to="/company/quality"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 font-semibold text-[#192448]"
                  >
                    {pendingReviews.length} submission{pendingReviews.length === 1 ? '' : 's'} awaiting QA
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                {pendingInvitations.length > 0 && (
                  <Link
                    to="/company/invitations"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 font-semibold text-[#192448]"
                  >
                    {pendingInvitations.length} pending invitation{pendingInvitations.length === 1 ? '' : 's'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </section>
          )}

          {/* Metrics Grid */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Active &amp; Draft Projects</span>
                <FolderKanban className="w-4 h-4 text-[#3B63F5]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">{projects.length}</div>
              <div className="text-xs text-[#737B91]">
                {activeProjects} active · {draftProjects} draft
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Total Tasks</span>
                <Briefcase className="w-4 h-4 text-[#7143EC]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">{tasks.length}</div>
              <div className="text-xs text-[#737B91]">{tasksInProgress} accepted or in progress</div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Contributor Assignments</span>
                <Users className="w-4 h-4 text-[#3B63F5]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">{assignments.length}</div>
              <div className="text-xs text-[#737B91]">Assigned through task publishing</div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Pending QA Reviews</span>
                <CheckSquare className="w-4 h-4 text-[#7143EC]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {pendingReviews.length}
              </div>
              <div className="text-xs text-[#737B91]">Awaiting reviewer rubric sign-off</div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Approved Deliverables</span>
                <ShieldCheck className="w-4 h-4 text-[#3B63F5]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {approvedDeliverables}
              </div>
              <div className="text-xs text-[#737B91]">Final QA approvals recorded</div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Unread Notifications</span>
                <Bell className="w-4 h-4 text-[#7143EC]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {unreadNotifications}
              </div>
              <div className="text-xs text-[#737B91]">
                {datasets.length} dataset{datasets.length === 1 ? '' : 's'} registered
              </div>
            </div>
          </section>

          {/* Projects, QA Queue & Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Organization Projects
                </h2>
                <Link
                  to="/company/projects"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  View all
                </Link>
              </div>
              {projects.length === 0 ? (
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#192448]">No projects created yet</p>
                  <p className="text-xs text-[#737B91]">
                    Launch the 11-step Project Creation Studio to configure your first AI evaluation or annotation project.
                  </p>
                  <LinkButton to="/company/projects/new" variant="primary" size="sm">
                    Create Your First Project
                  </LinkButton>
                </div>
              ) : (
                <div className="space-y-3">
                  {projects.slice(0, 4).map((p) => (
                    <Link
                      key={p.id}
                      to={`/company/projects/${p.id}`}
                      className="block rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#192448]">{p.title}</span>
                        <StatusTag label={p.status.replace(/_/g, ' ')} tone="lavender" />
                      </div>
                      <div className="text-xs text-[#737B91] mt-1">
                        {p.workflowType} · {p.qualityMode.replace(/_/g, ' ')} · Target {p.targetContributorCount} contributors
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-[#ECECF5] space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#737B91]">Recent Tasks</h3>
                  <Link to="/company/tasks" className="text-xs font-semibold text-[#3B63F5] hover:underline">
                    Open Tasks
                  </Link>
                </div>
                {tasks.length === 0 ? (
                  <p className="text-xs text-[#737B91]">No tasks created yet. Add tasks in Workspace &amp; Tasks.</p>
                ) : (
                  tasks.slice(0, 3).map((t) => (
                    <Link
                      key={t.id}
                      to="/company/tasks"
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 text-xs text-[#192448]"
                    >
                      <span className="font-medium truncate">{t.title}</span>
                      <StatusTag label={t.status} tone="lavender" />
                    </Link>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Quality Assurance Queue &amp; Alerts
                </h2>
                <Link
                  to="/company/quality"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  Open QA Console
                </Link>
              </div>
              {pendingReviews.length === 0 ? (
                <p className="text-sm text-[#737B91]">No deliverables pending review right now.</p>
              ) : (
                <div className="space-y-2.5">
                  {pendingReviews.slice(0, 3).map((r) => (
                    <Link
                      key={r.id}
                      to="/company/quality"
                      className="block rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#192448]">{r.taskTitle}</span>
                        <StatusTag label="Pending QA" tone="info" />
                      </div>
                      <div className="text-xs text-[#737B91]">
                        {r.submissionReference} · {r.contributorName}
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              {notifications.length > 0 && (
                <div className="pt-2 border-t border-[#ECECF5] space-y-2">
                  {notifications.slice(0, 2).map((n) => (
                    <Link
                      key={n.id}
                      to={n.href}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[#F0EBFF]/50 border border-[#7143EC]/20 p-3 text-xs text-[#192448]"
                    >
                      <span className="font-medium">{n.title}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#7143EC] shrink-0" />
                    </Link>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-[#ECECF5] space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#737B91]">Recent Activity</h3>
                {recentActivity.length === 0 ? (
                  <p className="text-xs text-[#737B91]">No recent project activity yet.</p>
                ) : (
                  <div className="space-y-2">
                    {recentActivity.map((item) => (
                      <Link
                        key={item.key}
                        to={item.to}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 text-xs"
                      >
                        <span className="min-w-0">
                          <span className="block font-semibold text-[#192448] truncate">{item.title}</span>
                          <span className="block text-[#737B91]">{item.detail}</span>
                        </span>
                        <Clock className="w-3.5 h-3.5 text-[#737B91] shrink-0" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Quick Links */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6">
            <h2 className="font-display text-base font-bold text-[#192448] mb-3">
              Organization Quick Workflows
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <Link
                to="/company/projects/new"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-center justify-between"
              >
                <span className="font-semibold text-[#192448] flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-[#3B63F5]" />
                  Start a New Project
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#737B91]" />
              </Link>
              <Link
                to="/company/talent"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-center justify-between"
              >
                <span className="font-semibold text-[#192448] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#3B63F5]" />
                  Search &amp; Compare Talent
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#737B91]" />
              </Link>
              <Link
                to="/company/invitations"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-center justify-between"
              >
                <span className="font-semibold text-[#192448] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#7143EC]" />
                  Review Sent Invitations
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#737B91]" />
              </Link>
              <Link
                to="/company/tasks"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-center justify-between"
              >
                <span className="font-semibold text-[#192448] flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#3B63F5]" />
                  Workspace &amp; Tasks
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#737B91]" />
              </Link>
              <Link
                to="/company/notifications"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-center justify-between"
              >
                <span className="font-semibold text-[#192448] flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#7143EC]" />
                  Open Notifications
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#737B91]" />
              </Link>
              <Link
                to="/company/support"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-center justify-between"
              >
                <span className="font-semibold text-[#192448] flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-[#3B63F5]" />
                  Contact Company Support
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#737B91]" />
              </Link>
            </div>
          </section>
        </div>
      )}
    </CompanyShell>
  );
}
