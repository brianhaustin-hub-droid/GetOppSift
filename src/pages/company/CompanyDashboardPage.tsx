import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckSquare,
  Database,
  FolderKanban,
  PlusCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LinkButton } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { platformApiFetch } from '../../services/platformApi';
import {
  CompanyDataset,
  CompanyNotificationItem,
  CompanyOrganization,
  CompanyProject,
  CompanyQAReviewItem,
} from '../../types/platformExtended';

export function CompanyDashboardPage() {
  const { previewToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<CompanyOrganization | null>(null);
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [qaReviews, setQaReviews] = useState<CompanyQAReviewItem[]>([]);
  const [datasets, setDatasets] = useState<CompanyDataset[]>([]);
  const [notifications, setNotifications] = useState<CompanyNotificationItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const [orgRes, projRes, workRes, dsRes, notifRes] = await Promise.all([
        platformApiFetch<{ organization: CompanyOrganization }>('/api/v1/companies/organization', {
          token: previewToken,
        }),
        platformApiFetch<{ projects: CompanyProject[] }>('/api/v1/companies/projects', {
          token: previewToken,
        }),
        platformApiFetch<{ qaReviews: CompanyQAReviewItem[] }>('/api/v1/companies/workspace', {
          token: previewToken,
        }),
        platformApiFetch<{ datasets: CompanyDataset[] }>('/api/v1/companies/datasets', {
          token: previewToken,
        }),
        platformApiFetch<{ notifications: CompanyNotificationItem[] }>(
          '/api/v1/companies/notifications',
          { token: previewToken },
        ),
      ]);
      if (cancelled) return;
      setOrg(orgRes.data?.organization || null);
      setProjects(projRes.data?.projects || []);
      setQaReviews(workRes.data?.qaReviews || []);
      setDatasets(dsRes.data?.datasets || []);
      setNotifications(notifRes.data?.notifications || []);
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [previewToken]);

  const pendingReviews = qaReviews.filter((r) => r.status === 'pending_review');
  const activeOrReviewProjects = projects.filter(
    (p) => p.status === 'active' || p.status === 'under_review' || p.status === 'submitted',
  );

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

          {/* Metrics Grid */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Projects Pipeline</span>
                <FolderKanban className="w-4 h-4 text-[#3B63F5]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {projects.length}
              </div>
              <div className="text-xs text-[#737B91]">
                {activeOrReviewProjects.length} active or under review
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Pending QA Reviews</span>
                <CheckSquare className="w-4 h-4 text-[#7143EC]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {pendingReviews.length}
              </div>
              <div className="text-xs text-[#737B91]">
                Awaiting reviewer rubric sign-off
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Registered Datasets</span>
                <Database className="w-4 h-4 text-[#3B63F5]" />
              </div>
              <div className="font-mono-data text-2xl font-bold text-[#192448]">
                {datasets.length}
              </div>
              <div className="text-xs text-[#737B91]">Schema &amp; retention tracked</div>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#737B91]">
                <span>Billing Readiness</span>
                <ShieldCheck className="w-4 h-4 text-[#7143EC]" />
              </div>
              <div className="font-mono-data text-lg font-bold text-[#192448] pt-1">
                {org?.billingCurrency || 'USD'} Invoices
              </div>
              <div className="text-xs text-[#737B91]">No card credentials collected locally</div>
            </div>
          </section>

          {/* Projects & QA Queue */}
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
                    <div
                      key={r.id}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#192448]">{r.taskTitle}</span>
                        <StatusTag label="Pending QA" tone="info" />
                      </div>
                      <div className="text-xs text-[#737B91]">
                        {r.submissionReference} · {r.contributorName}
                      </div>
                    </div>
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
            </section>
          </div>

          {/* Quick Links */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6">
            <h2 className="font-display text-base font-bold text-[#192448] mb-3">
              Organization Quick Workflows
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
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
                to="/company/data"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-center justify-between"
              >
                <span className="font-semibold text-[#192448] flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#7143EC]" />
                  Manage Datasets &amp; Retention
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#737B91]" />
              </Link>
              <Link
                to="/company/organization"
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-center justify-between"
              >
                <span className="font-semibold text-[#192448] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#3B63F5]" />
                  Team Roles &amp; Permissions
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
