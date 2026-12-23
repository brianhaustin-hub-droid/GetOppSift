import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileSearch,
  FolderKanban,
  Scale,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { AdminShell } from '../../components/admin/AdminShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { LinkedInLogo } from '../../components/logos/LinkedInLogo';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  AdminVerificationQueueItem,
  CompanyOrganization,
  CompanyProject,
  ContributorPortfolio,
} from '../../types/platformExtended';
import { formatInternationalDate } from '../../utils/formatters';

export function AdminDashboardPage() {
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ metrics: Record<string, number> }>(
        '/api/v1/admin/overview',
        { token: sessionToken },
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
  }, [sessionToken]);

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
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ContributorPortfolio[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ contributors: ContributorPortfolio[] }>(
        '/api/v1/admin/contributors',
        { token: sessionToken },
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
  }, [sessionToken]);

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
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<CompanyOrganization[]>([]);

  async function load() {
    setLoading(true);
    const res = await platformApiFetch<{ companies: CompanyOrganization[] }>(
      '/api/v1/admin/companies',
      { token: sessionToken },
    );
    setCompanies(res.data?.companies || []);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [sessionToken]);

  async function updateStatus(orgId: string, verificationStatus: CompanyOrganization['verificationStatus']) {
    const res = await platformApiFetch<{ company: CompanyOrganization }>(
      `/api/v1/admin/companies/${orgId}/status`,
      { method: 'PATCH', token: sessionToken, body: { verificationStatus } },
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
                    tone={
                      org.verificationStatus === 'verified'
                        ? 'success'
                        : org.verificationStatus === 'action_required'
                          ? 'warning'
                          : 'lavender'
                    }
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
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<CompanyProject[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ projects: CompanyProject[] }>(
        '/api/v1/admin/projects',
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

  async function changeProjectStatus(id: string, status: CompanyProject['status']) {
    const res = await platformApiFetch<{ project: CompanyProject }>(
      `/api/v1/admin/projects/${id}/status`,
      { method: 'PATCH', token: sessionToken, body: { status } },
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

type AdminVerificationStatus = AdminVerificationQueueItem['status'];
type AdminVerificationTab = 'queue' | 'deletions';

function getQueueStatusTone(status: AdminVerificationStatus): StatusTone {
  switch (status) {
    case 'verified':
      return 'success';
    case 'action_required':
      return 'warning';
    case 'rejected':
      return 'danger';
    case 'pending_review':
    default:
      return 'lavender';
  }
}

function getQueueStatusLabel(status: AdminVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'action_required':
      return 'Action required';
    case 'rejected':
      return 'Rejected';
    case 'pending_review':
    default:
      return 'Pending review';
  }
}

function getSubjectTypeLabel(subjectType: AdminVerificationQueueItem['subjectType']): string {
  switch (subjectType) {
    case 'contributor_linkedin':
      return 'LinkedIn Profile Review';
    case 'contributor_identity':
      return 'Identity Document Check';
    case 'company_organization':
      return 'Organization Verification';
  }
}

function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function AdminVerificationsPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<AdminVerificationTab>('queue');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [queue, setQueue] = useState<AdminVerificationQueueItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | AdminVerificationStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewerNotes, setReviewerNotes] = useState('');
  const [notesError, setNotesError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<AdminVerificationStatus | null>(null);
  const [receipts, setReceipts] = useState<Array<Record<string, any>>>([]);
  const [receiptsError, setReceiptsError] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);

  async function loadReceipts() {
    setReceiptsError(null);
    const rec = await platformApiFetch<{ receipts: Array<Record<string, any>> }>(
      '/api/v1/admin/identity/deletions',
      { token: sessionToken },
    );
    if (!rec.ok) {
      setReceiptsError(rec.error?.message || 'Could not load identity deletion receipts.');
      return;
    }
    setReceipts(rec.data?.receipts || []);
  }

  async function runCleanup() {
    if (!window.confirm('Delete all active identity evidence records whose expiry time has passed?')) return;
    setCleaning(true);
    const res = await platformApiFetch<{ deletedRecords: number; failedRecords: number }>(
      '/api/v1/admin/identity/cleanup-expired',
      { method: 'POST', token: sessionToken, body: {} },
    );
    setCleaning(false);
    if (res.ok && res.data) {
      pushToast({
        tone: res.data.failedRecords > 0 ? 'error' : 'success',
        title: 'Expired evidence cleanup complete',
        description: `Deleted ${res.data.deletedRecords} record(s); ${res.data.failedRecords} failure(s).`,
      });
      await loadReceipts();
    } else {
      pushToast({ tone: 'error', title: 'Cleanup failed', description: res.error?.message });
    }
  }

  async function loadQueue() {
    setLoading(true);
    setLoadError(null);
    const res = await platformApiFetch<{ verifications: AdminVerificationQueueItem[] }>(
      '/api/v1/admin/verifications',
      { token: sessionToken },
    );
    if (!res.ok) {
      setLoadError(res.error?.message || 'Could not retrieve the verification review queue.');
      setLoading(false);
      return;
    }
    const items = (res.data?.verifications || []).filter(
      (item) => item.subjectType !== 'contributor_identity',
    );
    setQueue(items);
    setSelectedId((prev) =>
      prev && items.some((item) => item.id === prev) ? prev : items[0]?.id || null,
    );
    await loadReceipts();
    setLoading(false);
  }

  useEffect(() => {
    void loadQueue();
  }, [sessionToken]);

  const counts = useMemo(() => {
    return queue.reduce(
      (acc, item) => {
        acc.total += 1;
        acc[item.status] += 1;
        return acc;
      },
      {
        total: 0,
        pending_review: 0,
        action_required: 0,
        verified: 0,
        rejected: 0,
      },
    );
  }, [queue]);

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return queue.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.subjectName.toLowerCase().includes(q) ||
        item.detailLabel.toLowerCase().includes(q) ||
        item.subjectType.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [queue, statusFilter, searchQuery]);

  const selectedItem = useMemo(() => {
    if (!selectedId) return filteredQueue[0] || null;
    return filteredQueue.find((v) => v.id === selectedId) || filteredQueue[0] || null;
  }, [filteredQueue, selectedId]);

  useEffect(() => {
    setReviewerNotes(selectedItem?.reviewerNotes || '');
    setNotesError(null);
  }, [selectedItem?.id]);

  async function decide(id: string, status: 'verified' | 'rejected' | 'action_required') {
    const trimmed = reviewerNotes.trim();
    if (trimmed.length < 3) {
      setNotesError('Enter reviewer notes (at least 3 characters) before recording a decision.');
      return;
    }
    setNotesError(null);
    setSubmitting(status);
    const res = await platformApiFetch<{ verification: AdminVerificationQueueItem }>(
      `/api/v1/admin/verifications/${id}/decision`,
      {
        method: 'POST',
        token: sessionToken,
        body: { status, reviewerNotes: trimmed },
      },
    );
    setSubmitting(null);
    if (res.ok && res.data) {
      setQueue((prev) => prev.map((v) => (v.id === id ? res.data!.verification : v)));
      setReviewerNotes(res.data.verification.reviewerNotes || trimmed);
      pushToast({
        tone: 'success',
        title: `Case marked ${getQueueStatusLabel(status)}`,
        description: `Recorded decision for ${res.data.verification.subjectName}.`,
      });
    } else {
      pushToast({
        tone: 'error',
        title: 'Verification decision failed',
        description: res.error?.message || 'The server rejected this decision.',
      });
    }
  }

  return (
    <AdminShell
      title="LinkedIn & Organization Verifications"
      subtitle="Human review dashboard for submitted public LinkedIn URLs and organization checks. First-party identity cases are reviewed in Identity Verification."
    >
      <div className="space-y-6">
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#737B91] max-w-2xl leading-relaxed">
            First-party OppSift identity cases use a separate encrypted-evidence workflow and review queue.
            LinkedIn decisions here never change a contributor&apos;s government identity verification status.
          </p>
          <LinkButton to="/admin/identity" variant="secondary" size="sm">
            <ShieldCheck className="w-4 h-4" />
            Open Identity Verification Queue
          </LinkButton>
        </div>
        {/* Top Mode Tabs */}
        <div
          role="tablist"
          aria-label="Verification operations views"
          className="flex flex-wrap gap-2 border-b border-[#ECECF5] pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'queue'}
            onClick={() => setActiveTab('queue')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              activeTab === 'queue'
                ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                : 'bg-white text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Review Queue ({counts.total})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'deletions'}
            onClick={() => setActiveTab('deletions')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              activeTab === 'deletions'
                ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                : 'bg-white text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Deletion Operations
          </button>
        </div>

        {activeTab === 'deletions' ? (
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Identity Data Deletion Operations
                </h2>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  Real deletion receipts recorded by the OppSift backend when contributors delete identity data.
                  Raw identity images are never displayed here.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" loading={cleaning} onClick={() => void runCleanup()}>
                  <Trash2 className="w-4 h-4" />
                  Clean Up Expired Evidence
                </Button>
                <LinkButton to="/admin/identity" variant="outline" size="sm">
                  Identity Queue
                </LinkButton>
              </div>
            </div>

            {receiptsError && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">
                {receiptsError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { label: 'Total Receipts', value: receipts.length },
                { label: 'Completed', value: receipts.filter((r) => r.status === 'completed').length },
                { label: 'Pending / Failed', value: receipts.filter((r) => r.status !== 'completed').length },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4"
                >
                  <div className="text-xs font-medium text-[#737B91]">{stat.label}</div>
                  <div className="font-display text-2xl font-bold text-[#192448] mt-1">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            {receipts.length === 0 ? (
              <EmptyState
                icon={<Trash2 className="w-6 h-6" />}
                title="No deletion receipts yet"
                description="Receipts appear only when the backend confirms a contributor identity-data deletion."
              />
            ) : (
              <div className="rounded-2xl border border-[#ECECF5] divide-y divide-[#ECECF5] text-xs">
                {receipts.map((r) => (
                  <div key={String(r.id || r.receipt_reference)} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-mono-data font-semibold text-[#192448]">{String(r.receipt_reference || '')}</div>
                      <div className="text-[#737B91]">
                        Case {r.case_id ? String(r.case_id).slice(0, 8).toUpperCase() : 'all cases'} ·{' '}
                        {(Array.isArray(r.categories_deleted) ? r.categories_deleted : []).join(', ') || 'no categories listed'}
                      </div>
                      <div className="text-[#737B91]">
                        Requested {formatInternationalDate(r.requested_at)}
                        {r.completed_at ? ` · Completed ${formatInternationalDate(r.completed_at)}` : ''}
                      </div>
                    </div>
                    <StatusTag
                      label={String(r.status || 'unknown').replace(/_/g, ' ')}
                      tone={r.status === 'completed' ? 'success' : r.status === 'failed' ? 'danger' : 'warning'}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* KPI Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                { label: 'Total Cases', value: counts.total, accent: 'text-[#192448]' },
                { label: 'Pending Review', value: counts.pending_review, accent: 'text-[#7143EC]' },
                { label: 'Action Required', value: counts.action_required, accent: 'text-amber-700' },
                { label: 'Verified', value: counts.verified, accent: 'text-emerald-700' },
                { label: 'Rejected', value: counts.rejected, accent: 'text-rose-700' },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-4 min-w-0"
                >
                  <div className="text-xs font-medium text-[#737B91] truncate">{kpi.label}</div>
                  <div className={`font-display text-2xl font-bold mt-1 ${kpi.accent}`}>
                    {loading ? '—' : kpi.value}
                  </div>
                </div>
              ))}
            </div>

            {loading ? (
              <LoadingState label="Loading verification queue..." />
            ) : loadError ? (
              <ErrorState
                title="Unable to load verification queue"
                message={loadError}
                onRetry={() => void loadQueue()}
              />
            ) : queue.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="w-6 h-6" />}
                title="Verification queue is clear"
                description="Pending LinkedIn URL reviews and company verification cases appear here. First-party identity cases are in Identity Verification."
              />
            ) : (
              <div className="space-y-4">
                {/* Search & Status Filters */}
                <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-0 max-w-md">
                    <Search className="w-4 h-4 text-[#737B91] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, URL, subject type, or case ID..."
                      aria-label="Search verification queue"
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] pl-9 pr-3 py-2 text-sm text-[#192448] placeholder:text-[#737B91] focus:outline-2 focus:outline-[#3B63F5]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['all', 'All'],
                        ['pending_review', 'Pending'],
                        ['action_required', 'Action required'],
                        ['verified', 'Verified'],
                        ['rejected', 'Rejected'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStatusFilter(key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          statusFilter === key
                            ? 'bg-[#192448] text-white border-[#192448]'
                            : 'bg-[#F8F8FF] text-[#4C5570] border-[#ECECF5] hover:border-[#3B63F5]/40'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredQueue.length === 0 ? (
                  <EmptyState
                    icon={<FileSearch className="w-6 h-6" />}
                    title="No matching verification cases"
                    description="Adjust your search query or status filter to inspect other queued cases."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSearchQuery('');
                          setStatusFilter('all');
                        }}
                      >
                        Reset filters
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                    {/* Queue List */}
                    <div className="xl:col-span-5 space-y-2.5">
                      {filteredQueue.map((item) => {
                        const isSelected = selectedItem?.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedId(item.id)}
                            className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#F8F8FF] border-[#3B63F5] shadow-[0_6px_20px_-10px_rgba(59,99,245,0.28)]'
                                : 'bg-white border-[#ECECF5] hover:border-[#3B63F5]/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {item.subjectType === 'contributor_linkedin' ? (
                                  <LinkedInLogo size="xs" />
                                ) : item.subjectType === 'company_organization' ? (
                                  <Building2 className="w-4 h-4 text-[#7143EC] shrink-0" />
                                ) : (
                                  <ShieldCheck className="w-4 h-4 text-[#3B63F5] shrink-0" />
                                )}
                                <span className="text-sm font-bold text-[#192448] truncate">
                                  {item.subjectName}
                                </span>
                              </div>
                              <StatusTag
                                label={getQueueStatusLabel(item.status)}
                                tone={getQueueStatusTone(item.status)}
                              />
                            </div>
                            <p className="text-xs text-[#737B91] mt-1.5 break-all">
                              {item.detailLabel}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 pt-2 border-t border-[#ECECF5] text-[11px] text-[#737B91]">
                              <span>{getSubjectTypeLabel(item.subjectType)}</span>
                              <span>{formatInternationalDate(item.submittedAt)}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Case Details, Evidence Viewer, Validation Breakdown & Reviewer Decision */}
                    {selectedItem && (
                      <div className="xl:col-span-7 space-y-4">
                        <section className="rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 space-y-5">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#ECECF5] pb-4">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {selectedItem.subjectType === 'contributor_linkedin' ? (
                                  <LinkedInLogo size="sm" />
                                ) : selectedItem.subjectType === 'company_organization' ? (
                                  <Building2 className="w-5 h-5 text-[#7143EC] shrink-0" />
                                ) : (
                                  <ShieldCheck className="w-5 h-5 text-[#3B63F5] shrink-0" />
                                )}
                                <h2 className="font-display text-lg font-bold text-[#192448] break-words">
                                  {selectedItem.subjectName}
                                </h2>
                              </div>
                              <p className="text-xs text-[#737B91]">
                                {getSubjectTypeLabel(selectedItem.subjectType)} · Case ID:{' '}
                                <span className="font-mono-data text-[#192448]">
                                  {selectedItem.id}
                                </span>
                              </p>
                            </div>
                            <StatusTag
                              label={getQueueStatusLabel(selectedItem.status)}
                              tone={getQueueStatusTone(selectedItem.status)}
                            />
                          </div>

                          {/* Evidence Viewer */}
                          <div className="space-y-2">
                            <h3 className="text-xs font-bold uppercase tracking-wide text-[#737B91]">
                              Evidence Viewer
                            </h3>
                            {selectedItem.subjectType === 'contributor_linkedin' ? (
                              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2.5">
                                <div className="flex items-center gap-2">
                                  <LinkedInLogo size="xs" showWordmark />
                                  <span className="text-[11px] text-[#737B91]">
                                    Public profile URL submission (separate from government ID)
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-sm font-medium text-[#192448] break-all">
                                    {selectedItem.detailLabel}
                                  </span>
                                  {isSafeHttpsUrl(selectedItem.detailLabel) && (
                                    <a
                                      href={selectedItem.detailLabel}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A66C2] hover:underline shrink-0"
                                    >
                                      Open profile
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                </div>
                                <p className="text-xs text-[#737B91]">
                                  Automated scraping and LinkedIn OAuth are disabled. Verify
                                  consistency manually before recording a decision.
                                </p>
                              </div>
                            ) : (
                              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
                                <div className="text-sm font-medium text-[#192448] break-words">
                                  {selectedItem.detailLabel}
                                </div>
                                <p className="text-xs text-[#737B91] leading-relaxed">
                                  {selectedItem.subjectType === 'contributor_identity'
                                    ? 'No raw government ID image is returned by the current backend API. OppSift does not store document photos in client storage or expose unencrypted ID files in the browser.'
                                    : 'No external corporate registry PDF is attached via the current API. Confirm organization details against the company record before deciding.'}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Validation Breakdown (strictly truthful metadata) */}
                          <div className="space-y-2">
                            <h3 className="text-xs font-bold uppercase tracking-wide text-[#737B91]">
                              Validation Breakdown
                            </h3>
                            <div className="rounded-xl border border-[#ECECF5] divide-y divide-[#ECECF5] text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                                <span className="text-[#737B91]">Subject Reference</span>
                                <span className="font-mono-data text-[#192448] break-all">
                                  {selectedItem.subjectId}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                                <span className="text-[#737B91]">Submitted On</span>
                                <span className="font-medium text-[#192448]">
                                  {formatInternationalDate(selectedItem.submittedAt)}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                                <span className="text-[#737B91]">Automated OCR / Extraction</span>
                                <span className="text-[#737B91]">Not enabled</span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                                <span className="text-[#737B91]">Biometric / Liveness Check</span>
                                <span className="text-[#737B91]">Not enabled</span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                                <span className="text-[#737B91]">Review Mode</span>
                                <span className="font-medium text-[#192448]">Human reviewer</span>
                              </div>
                            </div>
                          </div>

                          {/* Reviewer Decision Form */}
                          <div className="space-y-3 pt-1 border-t border-[#ECECF5]">
                            <label className="block space-y-1.5">
                              <span className="text-xs font-bold uppercase tracking-wide text-[#737B91]">
                                Reviewer Notes <span className="text-rose-600">*</span>
                              </span>
                              <textarea
                                value={reviewerNotes}
                                onChange={(e) => {
                                  setReviewerNotes(e.target.value);
                                  if (notesError) setNotesError(null);
                                }}
                                rows={3}
                                maxLength={1000}
                                placeholder="Document the specific basis for verifying, requesting action, or rejecting this case (minimum 3 characters)..."
                                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448] placeholder:text-[#737B91] focus:outline-2 focus:outline-[#3B63F5]"
                              />
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className={notesError ? 'text-rose-600 font-medium' : 'text-[#737B91]'}>
                                  {notesError || 'Saved with the reviewer decision via POST /api/v1/admin/verifications/:id/decision.'}
                                </span>
                                <span className="text-[#737B91] shrink-0">
                                  {reviewerNotes.trim().length}/1000
                                </span>
                              </div>
                            </label>

                            <div className="flex flex-wrap gap-2.5">
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={submitting !== null}
                                onClick={() => void decide(selectedItem.id, 'verified')}
                              >
                                <CheckCircle2 className="w-4 h-4 mr-1.5" />
                                {submitting === 'verified' ? 'Saving...' : 'Verify'}
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={submitting !== null}
                                onClick={() => void decide(selectedItem.id, 'action_required')}
                              >
                                <AlertCircle className="w-4 h-4 mr-1.5" />
                                {submitting === 'action_required' ? 'Saving...' : 'Request Action'}
                              </Button>
                              <button
                                type="button"
                                disabled={submitting !== null}
                                onClick={() => void decide(selectedItem.id, 'rejected')}
                                className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 transition-colors cursor-pointer"
                              >
                                <XCircle className="w-4 h-4 mr-1.5" />
                                {submitting === 'rejected' ? 'Saving...' : 'Reject'}
                              </button>
                            </div>
                          </div>
                        </section>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AdminShell>
  );
}
