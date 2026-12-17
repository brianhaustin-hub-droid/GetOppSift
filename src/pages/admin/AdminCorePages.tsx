import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Compass,
  FolderKanban,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { AdminShell } from '../../components/admin/AdminShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  AdminVerificationQueueItem,
  CompanyOrganization,
  CompanyProject,
  ContributorPortfolio,
} from '../../types/platformExtended';

export function AdminDashboardPage() {
  const { previewToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ metrics: Record<string, number> }>(
        '/api/v1/admin/overview',
        { token: previewToken },
      );
      if (!cancelled) {
        setMetrics(res.data?.metrics || null);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [previewToken]);

  return (
    <AdminShell
      title="Admin Operations Overview"
      subtitle="Monitor contributors, organization verifications, structured opportunity publishing (~750-role catalogue pipeline), assessment governance, and QA escalations."
      actions={
        <LinkButton to="/admin/opportunities" variant="primary" size="sm">
          Import / Manage Opportunities
        </LinkButton>
      }
    >
      {loading || !metrics ? (
        <LoadingState label="Loading platform telemetry..." />
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Contributors', metrics.totalContributors ?? 0, '/admin/contributors', Users],
              ['Companies', metrics.totalCompanies ?? 0, '/admin/companies', Building2],
              ['Pending Verifications', metrics.pendingVerifications ?? 0, '/admin/verifications', ShieldCheck],
              ['Projects in Pipeline', metrics.activeAndReviewProjects ?? 0, '/admin/projects', FolderKanban],
              ['Published Opportunities', metrics.publishedOpportunities ?? 0, '/admin/opportunities', Compass],
              ['Draft Opportunities', metrics.draftOpportunities ?? 0, '/admin/opportunities', Compass],
              ['Pending QA Items', metrics.pendingQaReviews ?? 0, '/admin/reviews', CheckCircle2],
              ['Open Disputes', metrics.openDisputes ?? 0, '/admin/disputes', Scale],
            ].map(([label, val, href, Icon]) => {
              const IconComp = Icon as typeof Users;
              return (
                <Link
                  key={label as string}
                  to={href as string}
                  className="rounded-2xl bg-white border border-[#ECECF5] hover:border-[#3B63F5]/40 p-5 space-y-1.5 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs text-[#737B91]">
                    <span>{label as string}</span>
                    <IconComp className="w-4 h-4 text-[#3B63F5]" />
                  </div>
                  <div className="font-mono-data text-2xl font-bold text-[#192448]">
                    {val as number}
                  </div>
                </Link>
              );
            })}
          </section>
        </div>
      )}
    </AdminShell>
  );
}

export function AdminContributorsPage() {
  const { contributorId } = useParams();
  const { previewToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ContributorPortfolio[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ contributors: ContributorPortfolio[] }>(
        '/api/v1/admin/contributors',
        { token: previewToken },
      );
      if (!cancelled) {
        setItems(res.data?.contributors || []);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [previewToken]);

  const focused = contributorId ? items.find((c) => c.uid === contributorId) : null;

  return (
    <AdminShell
      title={focused ? focused.fullName : 'Contributors Directory'}
      subtitle="Inspect contributor portfolios, declared skills vs. verified credentials, and public visibility states."
    >
      {loading ? (
        <LoadingState label="Loading contributors..." />
      ) : focused ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-[#192448]">{focused.fullName}</h2>
          <p className="text-sm text-[#4C5570]">{focused.headline}</p>
          <div className="text-xs text-[#737B91]">
            Country: {focused.country} · Visibility: {focused.visibility} · Case studies: {focused.caseStudies.length}
          </div>
          <Link to={`/talent/${focused.slug}`} className="text-xs font-semibold text-[#3B63F5] hover:underline">
            View public portfolio (/talent/{focused.slug})
          </Link>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="No contributors registered"
          description="Registered contributor records appear here for verification and eligibility review."
        />
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <Link
              key={c.uid}
              to={`/admin/contributors/${c.uid}`}
              className="block rounded-2xl bg-white border border-[#ECECF5] hover:border-[#3B63F5]/40 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#192448]">{c.fullName}</div>
                  <div className="text-xs text-[#737B91]">
                    {c.country} · {c.headline}
                  </div>
                </div>
                <StatusTag label={c.visibility} tone="lavender" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </AdminShell>
  );
}

export function AdminCompaniesPage() {
  const { companyId } = useParams();
  const { previewToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<CompanyOrganization[]>([]);

  async function load() {
    setLoading(true);
    const res = await platformApiFetch<{ companies: CompanyOrganization[] }>(
      '/api/v1/admin/companies',
      { token: previewToken },
    );
    setCompanies(res.data?.companies || []);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [previewToken]);

  async function updateStatus(orgId: string, verificationStatus: CompanyOrganization['verificationStatus']) {
    const res = await platformApiFetch<{ company: CompanyOrganization }>(
      `/api/v1/admin/companies/${orgId}/status`,
      { method: 'PATCH', token: previewToken, body: { verificationStatus } },
    );
    if (res.ok && res.data) {
      setCompanies((prev) => prev.map((c) => (c.id === orgId ? res.data!.company : c)));
      pushToast({ tone: 'success', title: `Organization marked ${verificationStatus}` });
    } else {
      pushToast({ tone: 'error', title: 'Update failed', description: res.error?.message });
    }
  }

  const focused = companyId ? companies.find((c) => c.id === companyId) : null;
  const list = focused ? [focused] : companies;

  return (
    <AdminShell
      title={focused ? focused.name : 'Companies & Verification'}
      subtitle="Review company legitimacy, onboarding completeness, and verification approvals."
    >
      {loading ? (
        <LoadingState label="Loading companies..." />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<Building2 className="w-6 h-6" />}
          title="No companies registered"
          description="Registered organizations requesting project access appear here."
        />
      ) : (
        <div className="space-y-4">
          {list.map((org) => (
            <div
              key={org.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/admin/companies/${org.id}`}
                    className="text-base font-bold text-[#192448] hover:text-[#3B63F5]"
                  >
                    {org.name}
                  </Link>
                  <StatusTag
                    label={org.verificationStatus.replace(/_/g, ' ')}
                    tone={org.verificationStatus === 'verified' ? 'success' : 'lavender'}
                  />
                </div>
                <p className="text-xs text-[#737B91]">
                  {org.industry} · {org.country} · Rep: {org.primaryRepresentative}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => updateStatus(org.id, 'verified')}
                >
                  Approve Organization
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => updateStatus(org.id, 'action_required')}
                >
                  Request Clarification
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}

export function AdminProjectsAndReviewsPage({ mode = 'projects' }: { mode?: 'projects' | 'reviews' }) {
  const { projectId } = useParams();
  const { previewToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<CompanyProject[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ projects: CompanyProject[] }>(
        '/api/v1/admin/projects',
        { token: previewToken },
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
  }, [previewToken]);

  async function changeProjectStatus(id: string, status: CompanyProject['status']) {
    const res = await platformApiFetch<{ project: CompanyProject }>(
      `/api/v1/admin/projects/${id}/status`,
      { method: 'PATCH', token: previewToken, body: { status } },
    );
    if (res.ok && res.data) {
      setProjects((prev) => prev.map((p) => (p.id === id ? res.data!.project : p)));
      pushToast({ tone: 'success', title: `Project status updated to ${status}` });
    } else {
      pushToast({ tone: 'error', title: 'Project update failed', description: res.error?.message });
    }
  }

  const list = projectId ? projects.filter((p) => p.id === projectId) : projects;

  return (
    <AdminShell
      title={mode === 'reviews' ? 'Platform Reviews & Quality Governance' : 'Projects Oversight'}
      subtitle="Approve submitted company projects, inspect QA sampling policies, or pause active batches."
    >
      {loading ? (
        <LoadingState label="Loading platform projects..." />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-6 h-6" />}
          title="No projects in review queue"
          description="Company projects created via Project Creation Studio appear here for operations review."
        />
      ) : (
        <div className="space-y-4">
          {list.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/admin/projects/${p.id}`}
                    className="font-display text-base font-bold text-[#192448] hover:text-[#3B63F5]"
                  >
                    {p.title}
                  </Link>
                  <StatusTag label={p.status.replace(/_/g, ' ')} tone="lavender" />
                </div>
                <p className="text-xs text-[#737B91]">
                  {p.organizationName} · {p.workflowType} · {p.qualityMode.replace(/_/g, ' ')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => changeProjectStatus(p.id, 'active')}
                >
                  Activate Project
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => changeProjectStatus(p.id, 'paused')}
                >
                  Pause
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}

export function AdminVerificationsPage() {
  const { previewToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState<AdminVerificationQueueItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ verifications: AdminVerificationQueueItem[] }>(
        '/api/v1/admin/verifications',
        { token: previewToken },
      );
      if (!cancelled) {
        setQueue(res.data?.verifications || []);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [previewToken]);

  async function decide(id: string, status: 'verified' | 'rejected' | 'action_required') {
    const res = await platformApiFetch<{ verification: AdminVerificationQueueItem }>(
      `/api/v1/admin/verifications/${id}/decision`,
      {
        method: 'POST',
        token: previewToken,
        body: { status, reviewerNotes: `Reviewed via Admin Console (${status})` },
      },
    );
    if (res.ok && res.data) {
      setQueue((prev) => prev.map((v) => (v.id === id ? res.data!.verification : v)));
      pushToast({ tone: 'success', title: `Verification marked ${status}` });
    } else {
      pushToast({ tone: 'error', title: 'Verification action failed', description: res.error?.message });
    }
  }

  return (
    <AdminShell
      title="Identity, LinkedIn & Organization Verifications"
      subtitle="Human review queue for submitted public LinkedIn URLs and organization verification checks."
    >
      {loading ? (
        <LoadingState label="Loading verification queue..." />
      ) : queue.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-6 h-6" />}
          title="Verification queue is clear"
          description="Pending LinkedIn URL reviews and company verification checks appear here."
        />
      ) : (
        <div className="space-y-3">
          {queue.map((v) => (
            <div
              key={v.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#192448]">{v.subjectName}</span>
                  <StatusTag
                    label={v.status.replace(/_/g, ' ')}
                    tone={v.status === 'verified' ? 'success' : 'lavender'}
                  />
                </div>
                <p className="text-xs text-[#737B91] mt-0.5">
                  {v.subjectType.replace(/_/g, ' ')} · {v.detailLabel}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={() => decide(v.id, 'verified')}>
                  Verify
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => decide(v.id, 'action_required')}
                >
                  Request Clarification
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
