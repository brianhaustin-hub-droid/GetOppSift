import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  CreditCard,
  Database,
  HelpCircle,
  Plus,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  CompanyDataset,
  CompanyInvoice,
  CompanyNotificationItem,
  CompanyOrganization,
  CompanyProject,
  CompanyQAReviewItem,
  CompanyTeamInvitation,
  OrganizationMember,
} from '../../types/platformExtended';

export function CompanyQualityPages() {
  const { projectId } = useParams();
  const { previewToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<CompanyQAReviewItem[]>([]);
  const [selectedNotes, setSelectedNotes] = useState<Record<string, string>>({});

  async function loadReviews() {
    setLoading(true);
    const res = await platformApiFetch<{ qaReviews: CompanyQAReviewItem[] }>(
      '/api/v1/companies/workspace',
      { token: previewToken },
    );
    const all = res.data?.qaReviews || [];
    setReviews(projectId ? all.filter((r) => r.projectId === projectId) : all);
    setLoading(false);
  }

  useEffect(() => {
    void loadReviews();
  }, [previewToken, projectId]);

  async function handleDecision(
    review: CompanyQAReviewItem,
    status: 'approved' | 'revision_requested' | 'rejected' | 'escalated',
  ) {
    const notes = selectedNotes[review.id] || `Marked ${status.replace(/_/g, ' ')} during QA review.`;
    const res = await platformApiFetch<{ review: CompanyQAReviewItem }>(
      `/api/v1/companies/quality/${review.id}/decision`,
      {
        method: 'POST',
        token: previewToken,
        body: {
          status,
          reviewerNotes: notes,
          rubricScores: review.rubricScores,
        },
      },
    );
    if (res.ok && res.data) {
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? res.data!.review : r)),
      );
      pushToast({ tone: 'success', title: `Submission marked ${status.replace(/_/g, ' ')}` });
    } else {
      pushToast({ tone: 'error', title: 'QA action blocked', description: res.error?.message });
    }
  }

  return (
    <CompanyShell
      title="Quality Assurance & Reviews"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Quality & Reviews' },
      ]}
      subtitle="Inspect contributor deliverables against explicit project rubrics. Submissions support Single, Double, Consensus, and Escalation workflows without allowing self-approval."
    >
      {loading ? (
        <LoadingState label="Loading QA review queue..." />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-6 h-6" />}
          title="QA queue is empty"
          description="Deliverables submitted by project contributors will appear here for rubric grading and sign-off."
        />
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-mono-data text-[#737B91]">
                    {r.submissionReference} · {r.qualityMode.replace(/_/g, ' ')}
                  </span>
                  <h2 className="font-display text-lg font-bold text-[#192448]">
                    {r.taskTitle}
                  </h2>
                  <p className="text-xs text-[#737B91]">
                    {r.projectTitle} · Contributor: {r.contributorName}
                  </p>
                </div>
                <StatusTag
                  label={r.status.replace(/_/g, ' ')}
                  tone={
                    r.status === 'approved'
                      ? 'success'
                      : r.status === 'rejected'
                        ? 'danger'
                        : 'lavender'
                  }
                />
              </div>

              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#192448]">
                {r.responseExcerpt}
              </div>

              <div className="flex flex-wrap gap-2">
                {Object.entries(r.rubricScores).map(([dim, score]) => (
                  <span
                    key={dim}
                    className="rounded-lg bg-[#F0EBFF]/70 px-3 py-1 text-xs font-semibold text-[#192448]"
                  >
                    {dim}: {score}/5
                  </span>
                ))}
              </div>

              <textarea
                rows={2}
                value={selectedNotes[r.id] ?? r.reviewerNotes}
                onChange={(e) =>
                  setSelectedNotes({ ...selectedNotes, [r.id]: e.target.value })
                }
                placeholder="Enter structured QA reviewer rationale..."
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-xs text-[#192448]"
              />

              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={() => handleDecision(r, 'approved')}>
                  Approve Deliverable
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDecision(r, 'revision_requested')}
                >
                  Request Revision
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDecision(r, 'rejected')}
                >
                  Reject Submission
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDecision(r, 'escalated')}
                >
                  Escalate to Consensus Lead
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyDataPages() {
  const { datasetId } = useParams();
  const { previewToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [datasets, setDatasets] = useState<CompanyDataset[]>([]);
  const [name, setName] = useState('');
  const [schemaSummary, setSchemaSummary] = useState('{ input: string, target_rubric: string }');
  const [itemCount, setItemCount] = useState(100);
  const [retentionDays, setRetentionDays] = useState(90);

  async function loadDatasets() {
    setLoading(true);
    const res = await platformApiFetch<{ datasets: CompanyDataset[] }>(
      '/api/v1/companies/datasets',
      { token: previewToken },
    );
    setDatasets(res.data?.datasets || []);
    setLoading(false);
  }

  useEffect(() => {
    void loadDatasets();
  }, [previewToken]);

  async function handleRegisterDataset(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await platformApiFetch<{ dataset: CompanyDataset }>('/api/v1/companies/datasets', {
      method: 'POST',
      token: previewToken,
      body: {
        name: name.trim(),
        projectId: null,
        dataTypes: ['Text', 'Prompts and completions'],
        schemaSummary: schemaSummary.trim(),
        itemCount,
        retentionDays,
        piiRedactionPolicy: 'Redacted prior to contributor task allocation.',
      },
    });
    if (res.ok && res.data) {
      setDatasets((prev) => [res.data!.dataset, ...prev]);
      setName('');
      pushToast({ tone: 'success', title: 'Dataset metadata registered' });
    }
  }

  const focused = datasetId ? datasets.find((d) => d.id === datasetId) : null;

  return (
    <CompanyShell
      title={focused ? focused.name : 'Datasets & Data Assets'}
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Datasets' },
      ]}
      subtitle="Track registered evaluation dataset schemas, version tags, and retention policies. Files selected locally are never claimed as uploaded without active cloud storage."
    >
      {loading ? (
        <LoadingState label="Loading dataset inventory..." />
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleRegisterDataset}
            className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#192448]">
              Register Dataset Specification
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dataset name..."
                className="sm:col-span-2 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm"
              />
              <input
                type="number"
                value={itemCount}
                onChange={(e) => setItemCount(Number(e.target.value) || 0)}
                placeholder="Item count"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm"
              />
              <input
                type="number"
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value) || 30)}
                placeholder="Retention days"
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              value={schemaSummary}
              onChange={(e) => setSchemaSummary(e.target.value)}
              className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-xs font-mono-data"
            />
            <Button type="submit" variant="primary" size="sm">
              <Plus className="w-3.5 h-3.5" />
              Register Dataset Metadata
            </Button>
          </form>

          {datasets.length === 0 ? (
            <EmptyState
              icon={<Database className="w-6 h-6" />}
              title="No datasets registered yet"
              description="Register dataset schemas and retention terms above to link them to evaluation batches."
            />
          ) : (
            <div className="space-y-3">
              {datasets.map((ds) => (
                <div
                  key={ds.id}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-base font-bold text-[#192448]">{ds.name}</div>
                    <StatusTag label={`${ds.version} · ${ds.status.replace(/_/g, ' ')}`} tone="info" />
                  </div>
                  <div className="text-xs text-[#737B91]">
                    {ds.projectTitle} · {ds.itemCount} items · Retention: {ds.retentionDays} days
                  </div>
                  <pre className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs font-mono-data text-[#192448] overflow-x-auto">
                    {ds.schemaSummary}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyAnalyticsPage() {
  const { previewToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [reviews, setReviews] = useState<CompanyQAReviewItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [projRes, workRes] = await Promise.all([
        platformApiFetch<{ projects: CompanyProject[] }>('/api/v1/companies/projects', {
          token: previewToken,
        }),
        platformApiFetch<{ qaReviews: CompanyQAReviewItem[] }>('/api/v1/companies/workspace', {
          token: previewToken,
        }),
      ]);
      if (!cancelled) {
        setProjects(projRes.data?.projects || []);
        setReviews(workRes.data?.qaReviews || []);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [previewToken]);

  const approvedCount = reviews.filter((r) => r.status === 'approved').length;
  const pendingCount = reviews.filter((r) => r.status === 'pending_review').length;
  const revisionCount = reviews.filter((r) => r.status === 'revision_requested').length;

  return (
    <CompanyShell
      title="Company Analytics"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Analytics' },
      ]}
      subtitle="Live operational breakdown derived strictly from recorded session projects and QA outcomes."
    >
      {loading ? (
        <LoadingState label="Computing workspace analytics..." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Configured Projects</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                {projects.length}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">QA Approved Submissions</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                {approvedCount}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Pending / Revision Items</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                {pendingCount + revisionCount}
              </div>
            </div>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#3B63F5]" />
              QA Review Distribution
            </h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-[#737B91]">
                No deliverable reviews recorded yet. Charts populate automatically as submissions enter QA.
              </p>
            ) : (
              <div className="space-y-3 max-w-xl">
                {[
                  ['Approved', approvedCount, 'bg-emerald-500'],
                  ['Pending Review', pendingCount, 'bg-[#3B63F5]'],
                  ['Revision Requested', revisionCount, 'bg-[#7143EC]'],
                ].map(([label, count, color]) => {
                  const pct = Math.round(((count as number) / Math.max(1, reviews.length)) * 100);
                  return (
                    <div key={label as string} className="space-y-1 text-xs">
                      <div className="flex justify-between font-medium text-[#192448]">
                        <span>{label}</span>
                        <span className="font-mono-data">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#F8F8FF] border border-[#ECECF5] overflow-hidden">
                        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyBillingPages({
  tab = 'overview',
}: {
  tab?: 'overview' | 'invoices' | 'transactions' | 'settings';
}) {
  const { previewToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [billing, setBilling] = useState<{
    currency: string;
    billingContactEmail: string;
    paymentProviderConfigured: boolean;
    totalEstimatedBudgetCap: number;
    invoices: CompanyInvoice[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ billingSummary: typeof billing }>(
        '/api/v1/companies/billing',
        { token: previewToken },
      );
      if (!cancelled) {
        setBilling(res.data?.billingSummary || null);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [previewToken]);

  return (
    <CompanyShell
      title={
        tab === 'invoices'
          ? 'Company Invoices'
          : tab === 'transactions'
            ? 'Transactions Ledger'
            : tab === 'settings'
              ? 'Billing Settings'
              : 'Company Billing & Budgets'
      }
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Billing' },
      ]}
    >
      {loading || !billing ? (
        <LoadingState label="Loading billing overview..." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Planned Project Budget Caps</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                {billing.currency} {billing.totalEstimatedBudgetCap.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Billing Contact</div>
              <div className="text-sm font-bold text-[#192448] mt-2 truncate">
                {billing.billingContactEmail || 'Not configured'}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Payment Collection Status</div>
              <div className="pt-2">
                <StatusTag label="Invoice-ready architecture (No card stored)" tone="neutral" />
              </div>
            </div>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#3B63F5]" />
              Invoices &amp; Transactions
            </h2>
            {billing.invoices.length === 0 ? (
              <p className="text-sm text-[#737B91]">
                No invoices generated yet. Approved contributor work settles into monthly invoice cycles once live billing is activated.
              </p>
            ) : (
              billing.invoices.map((inv) => (
                <div key={inv.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                  {inv.invoiceNumber} — {inv.currency} {inv.amount}
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyOrgPages({
  section = 'organization',
}: {
  section?: 'organization' | 'team' | 'invitations' | 'notifications' | 'support' | 'settings';
}) {
  const { previewToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<CompanyOrganization | null>(null);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [teamInvites, setTeamInvites] = useState<CompanyTeamInvitation[]>([]);
  const [notifications, setNotifications] = useState<CompanyNotificationItem[]>([]);

  const { pushToast } = useToast();
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'project_manager' | 'reviewer' | 'billing_manager' | 'viewer'>('project_manager');
  const [inviting, setInviting] = useState(false);

  async function handleTeamInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.includes('@')) {
      pushToast({ tone: 'error', title: 'Valid work email required' });
      return;
    }
    setInviting(true);
    const res = await platformApiFetch<{ invitation: CompanyTeamInvitation }>(
      '/api/v1/companies/team/invitations',
      {
        method: 'POST',
        token: previewToken,
        body: { email: inviteEmail.trim(), role: inviteRole },
      },
    );
    setInviting(false);
    if (res.ok && res.data) {
      setTeamInvites((prev) => [res.data!.invitation, ...prev]);
      setInviteEmail('');
      pushToast({ tone: 'success', title: 'Team invitation recorded', description: res.data.invitation.email });
    } else {
      pushToast({ tone: 'error', title: 'Unable to send team invite', description: res.error?.message });
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [orgRes, notifRes] = await Promise.all([
        platformApiFetch<{
          organization: CompanyOrganization;
          members: OrganizationMember[];
          invitations: CompanyTeamInvitation[];
        }>('/api/v1/companies/organization', { token: previewToken }),
        platformApiFetch<{ notifications: CompanyNotificationItem[] }>(
          '/api/v1/companies/notifications',
          { token: previewToken },
        ),
      ]);
      if (!cancelled) {
        setOrg(orgRes.data?.organization || null);
        setMembers(orgRes.data?.members || []);
        setTeamInvites(orgRes.data?.invitations || []);
        setNotifications(notifRes.data?.notifications || []);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [previewToken]);

  return (
    <CompanyShell
      title={
        section === 'notifications'
          ? 'Company Notifications'
          : section === 'support'
            ? 'Company Support'
            : section === 'settings'
              ? 'Organization Settings & RBAC'
              : 'Organization & Team'
      }
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: section },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading organization settings..." />
      ) : section === 'notifications' ? (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <EmptyState
              icon={<Bell className="w-6 h-6" />}
              title="No company notifications"
              description="Updates on project submissions, team invites, and QA reviews appear here."
            />
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1"
              >
                <div className="text-sm font-bold text-[#192448]">{n.title}</div>
                <p className="text-xs text-[#737B91]">{n.body}</p>
              </div>
            ))
          )}
        </div>
      ) : section === 'support' ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#3B63F5]" />
            <h2 className="font-display text-lg font-bold text-[#192448]">
              Enterprise Account Support
            </h2>
          </div>
          <p className="text-sm text-[#737B91] leading-relaxed">
            For project calibration, custom evaluation rubrics, or organization verification assistance from Orvantis Group LLC operations staff, use our Contact page or reach out through your assigned operations queue.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {org && (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-5 h-5 text-[#7143EC]" />
                  <h2 className="font-display text-lg font-bold text-[#192448]">{org.name}</h2>
                </div>
                <StatusTag label={org.verificationStatus.replace(/_/g, ' ')} tone="lavender" />
              </div>
              <p className="text-xs text-[#737B91]">
                {org.industry} · {org.country} · {org.timezone}
              </p>
            </section>
          )}

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4.5 h-4.5 text-[#3B63F5]" />
              <h3 className="font-display text-base font-bold text-[#192448]">
                Active Team Members &amp; Enforced RBAC Roles
              </h3>
            </div>

            <form
              onSubmit={handleTeamInvite}
              className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
            >
              <label className="flex-1 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Invite Teammate Email</span>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@organization.com"
                  className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs text-[#192448]"
                />
              </label>
              <label className="sm:w-48 space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Assigned Role</span>
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(
                      e.target.value as 'admin' | 'project_manager' | 'reviewer' | 'billing_manager' | 'viewer',
                    )
                  }
                  className="w-full rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs text-[#192448]"
                >
                  <option value="project_manager">Project Manager</option>
                  <option value="reviewer">QA Reviewer</option>
                  <option value="billing_manager">Billing Manager</option>
                  <option value="admin">Org Admin</option>
                  <option value="viewer">Viewer</option>
                </select>
              </label>
              <Button type="submit" variant="primary" size="sm" loading={inviting}>
                <Plus className="w-3.5 h-3.5" />
                Send Team Invite
              </Button>
            </form>

            <div className="divide-y divide-[#ECECF5]">
              {members.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#192448]">{m.fullName}</div>
                    <div className="text-[#737B91]">{m.email}</div>
                  </div>
                  <StatusTag label={m.role.replace(/_/g, ' ')} tone="info" />
                </div>
              ))}
              {teamInvites.map((inv) => (
                <div key={inv.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                  <div className="text-[#4C5570]">{inv.email} (Pending Invite)</div>
                  <StatusTag label={inv.role.replace(/_/g, ' ')} tone="warning" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-[11px] text-[#737B91]">
              {[
                ['Owner / Admin', 'Full organization, onboarding, billing & RBAC governance'],
                ['Project Manager', 'Create projects, manage datasets, invite contributors'],
                ['Reviewer / Billing / Viewer', 'Scoped QA sign-off, invoice access, or read-only reporting'],
              ].map(([roleTitle, desc]) => (
                <div key={roleTitle} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                  <div className="font-semibold text-[#192448] flex items-center gap-1">
                    <Settings className="w-3 h-3 text-[#3B63F5]" />
                    {roleTitle}
                  </div>
                  <div className="mt-0.5">{desc}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </CompanyShell>
  );
}
