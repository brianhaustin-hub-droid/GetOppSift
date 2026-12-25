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
import { useAuth } from '../../hooks/useAuth';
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
import type { SupportTicket } from '../../types/contributorPlatform';

export function CompanyQualityPages() {
  const { projectId } = useParams();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<CompanyQAReviewItem[]>([]);
  const [selectedNotes, setSelectedNotes] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [reviewFiles, setReviewFiles] = useState<
    Record<string, Array<{ id: string; originalFilename: string; contentType: string; sizeBytes: number }>>
  >({});
  const [loadingFilesFor, setLoadingFilesFor] = useState<string | null>(null);

  async function loadReviews() {
    setLoading(true);
    const res = await platformApiFetch<{ qaReviews: CompanyQAReviewItem[] }>(
      '/api/v1/companies/workspace',
      { token: sessionToken },
    );
    const all = res.data?.qaReviews || [];
    setReviews(projectId ? all.filter((r) => r.projectId === projectId) : all);
    setLoading(false);
  }

  useEffect(() => {
    void loadReviews();
  }, [sessionToken, projectId]);

  async function handleDecision(
    review: CompanyQAReviewItem,
    status: 'approved' | 'revision_requested' | 'rejected' | 'escalated',
  ) {
    if (decidingId) return;
    setDecidingId(review.id);
    const notes = selectedNotes[review.id] || `Marked ${status.replace(/_/g, ' ')} during QA review.`;
    const res = await platformApiFetch<{ review: CompanyQAReviewItem }>(
      `/api/v1/companies/quality/${review.id}/decision`,
      {
        method: 'POST',
        token: sessionToken,
        body: {
          status,
          reviewerNotes: notes,
          rubricScores: review.rubricScores,
        },
      },
    );
    setDecidingId(null);
    if (res.ok && res.data) {
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? res.data!.review : r)),
      );
      pushToast({ tone: 'success', title: `Submission marked ${status.replace(/_/g, ' ')}` });
    } else {
      pushToast({ tone: 'error', title: 'QA action blocked', description: res.error?.message });
    }
  }

  async function handleLoadFiles(review: CompanyQAReviewItem) {
    if (!review.projectId || !review.taskId) return;
    setLoadingFilesFor(review.id);
    const res = await platformApiFetch<{
      files: Array<{ id: string; originalFilename: string; contentType: string; sizeBytes: number }>;
    }>(`/api/v1/companies/projects/${review.projectId}/tasks/${review.taskId}/files`, {
      token: sessionToken,
    });
    setLoadingFilesFor(null);
    if (res.ok && res.data) {
      setReviewFiles((prev) => ({ ...prev, [review.id]: res.data!.files }));
    } else {
      pushToast({ tone: 'error', title: 'Unable to load deliverable files', description: res.error?.message });
    }
  }

  async function handleDownloadFile(fileId: string) {
    const res = await platformApiFetch<{ url: string }>(`/api/v1/files/${fileId}/download`, {
      token: sessionToken,
    });
    if (res.ok && res.data?.url) {
      window.open(res.data.url, '_blank', 'noopener,noreferrer');
    } else {
      pushToast({ tone: 'error', title: 'Download unavailable', description: res.error?.message });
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
                {r.responsePayload && Object.keys(r.responsePayload).length > 0 ? (
                  <pre className="whitespace-pre-wrap break-words font-mono-data">
                    {JSON.stringify(r.responsePayload, null, 2)}
                  </pre>
                ) : (
                  r.responseExcerpt
                )}
              </div>

              {r.projectId && r.taskId && (
                <div className="space-y-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleLoadFiles(r)}
                    disabled={loadingFilesFor === r.id}
                  >
                    {loadingFilesFor === r.id ? 'Loading files...' : 'View Submitted Files'}
                  </Button>
                  {(reviewFiles[r.id] || []).length > 0 && (
                    <ul className="space-y-1">
                      {reviewFiles[r.id].map((file) => (
                        <li
                          key={file.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 text-xs"
                        >
                          <span className="truncate text-[#192448]">{file.originalFilename}</span>
                          <button
                            type="button"
                            className="shrink-0 font-semibold text-[#3B63F5] hover:underline"
                            onClick={() => handleDownloadFile(file.id)}
                          >
                            Download
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {reviewFiles[r.id] && reviewFiles[r.id].length === 0 && (
                    <div className="text-xs text-[#737B91]">No files were attached to this submission.</div>
                  )}
                </div>
              )}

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
                <Button
                  variant="primary"
                  size="sm"
                  disabled={decidingId !== null || !['pending_review', 'escalated'].includes(r.status)}
                  onClick={() => handleDecision(r, 'approved')}
                >
                  Approve Deliverable
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={decidingId !== null || !['pending_review', 'escalated'].includes(r.status)}
                  onClick={() => handleDecision(r, 'revision_requested')}
                >
                  Request Revision
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={decidingId !== null || !['pending_review', 'escalated'].includes(r.status)}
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
  const { sessionToken } = usePlatformSession();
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
      { token: sessionToken },
    );
    setDatasets(res.data?.datasets || []);
    setLoading(false);
  }

  useEffect(() => {
    void loadDatasets();
  }, [sessionToken]);

  async function handleRegisterDataset(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await platformApiFetch<{ dataset: CompanyDataset }>('/api/v1/companies/datasets', {
      method: 'POST',
      token: sessionToken,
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
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [reviews, setReviews] = useState<CompanyQAReviewItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [projRes, workRes] = await Promise.all([
        platformApiFetch<{ projects: CompanyProject[] }>('/api/v1/companies/projects', {
          token: sessionToken,
        }),
        platformApiFetch<{ qaReviews: CompanyQAReviewItem[] }>('/api/v1/companies/workspace', {
          token: sessionToken,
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
  }, [sessionToken]);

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
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [billing, setBilling] = useState<{
    currency: string;
    billingContactEmail: string;
    paymentProviderConfigured: boolean;
    totalEstimatedBudgetCap: number;
    invoices: CompanyInvoice[];
    transactions: Array<{ id: string; reference: string; amount: number; currency: string; date: string; status: string; method?: string; invoiceNumber?: string }>;
  } | null>(null);
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [billingEmail, setBillingEmail] = useState('');
  const [billingCurrency, setBillingCurrency] = useState('USD');
  const [billingNotes, setBillingNotes] = useState('');
  const [savingBilling, setSavingBilling] = useState(false);
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

  async function handleSaveBilling(e: React.FormEvent) {
    e.preventDefault();
    setSavingBilling(true);
    const res = await platformApiFetch<{ organization?: { billingCurrency?: string; billingContactEmail?: string } }>(
      '/api/v1/companies/billing/settings',
      {
        method: 'PATCH',
        token: sessionToken,
        body: { billingContactEmail: billingEmail, billingCurrency, invoiceNotes: billingNotes },
      },
    );
    setSavingBilling(false);
    if (res.ok) {
      setBilling((prev) =>
        prev ? { ...prev, currency: billingCurrency, billingContactEmail: billingEmail } : prev,
      );
      pushToast({ tone: 'success', title: 'Billing settings saved' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to save billing settings', description: res.error?.message });
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [billingRes, projectsRes] = await Promise.all([
        platformApiFetch<{ billingSummary: typeof billing }>('/api/v1/companies/billing', { token: sessionToken }),
        platformApiFetch<{ projects: CompanyProject[] }>('/api/v1/companies/projects', { token: sessionToken }),
      ]);
      if (!cancelled) {
        const summary = billingRes.data?.billingSummary || null;
        setBilling(summary ? { ...summary, transactions: summary.transactions || [] } : null);
        setBillingEmail(summary?.billingContactEmail || '');
        setBillingCurrency(summary?.currency || 'USD');
        setProjects(projectsRes.data?.projects || []);
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const invoices = billing?.invoices || [];
  const transactions = billing?.transactions || [];
  const paidTotal = invoices.filter((i) => i.status === 'paid').reduce((a, i) => a + i.amount, 0);
  const outstandingTotal = invoices.filter((i) => i.status !== 'paid').reduce((a, i) => a + i.amount, 0);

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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Planned Project Budget Caps</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                {billing.currency} {billing.totalEstimatedBudgetCap.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Outstanding Balance</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                {billing.currency} {outstandingTotal.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Amount Paid</div>
              <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                {billing.currency} {paidTotal.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5">
              <div className="text-xs text-[#737B91]">Billing Contact</div>
              <div className="text-sm font-bold text-[#192448] mt-2 truncate">
                {billing.billingContactEmail || 'Not configured'}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-[#192448]">Payment Processing</div>
              <StatusTag label={billing.paymentProviderConfigured ? 'Configured' : 'Not configured'} tone={billing.paymentProviderConfigured ? 'success' : 'neutral'} />
            </div>
            {!billing.paymentProviderConfigured && (
              <p className="text-xs text-[#737B91]">
                External payment execution is not configured. Invoices and usage records remain viewable; no charges are initiated and no payments are fabricated.
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#192448]">Usage Summary</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                <div className="text-xs text-[#737B91]">Projects</div>
                <div className="font-mono-data text-lg font-bold text-[#192448]">{projects.length}</div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                <div className="text-xs text-[#737B91]">Invoices</div>
                <div className="font-mono-data text-lg font-bold text-[#192448]">{invoices.length}</div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                <div className="text-xs text-[#737B91]">Transactions</div>
                <div className="font-mono-data text-lg font-bold text-[#192448]">{transactions.length}</div>
              </div>
            </div>
          </div>

          {tab === 'settings' && (
            <form onSubmit={handleSaveBilling} className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-[#192448]">Billing Settings &amp; Invoice Metadata</h2>
              <p className="text-xs text-[#737B91]">These settings prepare invoice metadata only. Payment processing stays disabled.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1"><span className="text-xs font-semibold">Billing Contact Email</span><input type="email" required value={billingEmail} onChange={(e) => setBillingEmail(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></label>
                <label className="space-y-1"><span className="text-xs font-semibold">Billing Currency</span><select value={billingCurrency} onChange={(e) => setBillingCurrency(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm"><option>USD</option><option>EUR</option><option>GBP</option><option>CAD</option><option>AUD</option></select></label>
              </div>
              <label className="block space-y-1"><span className="text-xs font-semibold">Invoice Notes / Purchase Order Instructions</span><textarea rows={2} value={billingNotes} onChange={(e) => setBillingNotes(e.target.value)} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></label>
              <Button type="submit" variant="primary" size="sm" loading={savingBilling}>Save Billing Settings</Button>
            </form>
          )}

          {(tab === 'overview' || tab === 'invoices') && (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#3B63F5]" />
                Invoices
              </h2>
              {invoices.length === 0 ? (
                <p className="text-sm text-[#737B91]">
                  No invoices generated yet. Approved contributor work settles into monthly invoice cycles once live billing is activated.
                </p>
              ) : (
                <div className="space-y-3">
                  {invoices.map((inv) => (
                    <div key={inv.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-bold text-[#192448]">{inv.invoiceNumber}</div>
                        <StatusTag label={inv.status.replace(/_/g, ' ')} tone={inv.status === 'paid' ? 'success' : 'lavender'} />
                      </div>
                      <div className="text-xs text-[#737B91]">
                        {inv.currency} {inv.amount.toLocaleString()} · Issued {inv.issuedAt ? new Date(inv.issuedAt).toLocaleDateString() : '—'} · Due {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : '—'} · {inv.periodLabel || 'No period'}
                      </div>
                      <button type="button" onClick={() => setExpandedInvoiceId(expandedInvoiceId === inv.id ? null : inv.id)} className="text-xs text-[#3B63F5] font-semibold">
                        {expandedInvoiceId === inv.id ? 'Hide details' : 'View details'}
                      </button>
                      {expandedInvoiceId === inv.id && (
                        <div className="rounded-xl bg-white border border-[#ECECF5] p-3 text-xs space-y-1">
                          <div><span className="font-semibold">Reference:</span> {inv.invoiceNumber}</div>
                          <div><span className="font-semibold">Organization:</span> {inv.organizationId}</div>
                          <div><span className="font-semibold">Status:</span> {inv.status}</div>
                          <div><span className="font-semibold">Issued:</span> {inv.issuedAt || '—'}</div>
                          <div><span className="font-semibold">Due:</span> {inv.dueDate || '—'}</div>
                          <div><span className="font-semibold">Amount:</span> {inv.currency} {inv.amount.toLocaleString()}</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'transactions' && (
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#3B63F5]" />
                Payment History
              </h2>
              {transactions.length === 0 ? (
                <p className="text-sm text-[#737B91]">
                  No payment records found. Payments are only shown when verified records exist; no payments are fabricated.
                </p>
              ) : (
                <div className="space-y-3">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-[#192448]">{tx.reference}</div>
                        <StatusTag label={tx.status} tone={tx.status === 'paid' ? 'success' : 'lavender'} />
                      </div>
                      <div className="text-[#737B91] mt-1">
                        {tx.currency} {tx.amount.toLocaleString()} · {tx.date ? new Date(tx.date).toLocaleDateString() : '—'}{tx.method ? ` · ${tx.method}` : ''}{tx.invoiceNumber ? ` · Invoice ${tx.invoiceNumber}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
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
  const { sessionToken } = usePlatformSession();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<CompanyOrganization | null>(null);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [teamInvites, setTeamInvites] = useState<CompanyTeamInvitation[]>([]);
  const [notifications, setNotifications] = useState<CompanyNotificationItem[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [supportCategory, setSupportCategory] = useState<SupportTicket['category']>('general');
  const [supportSearch, setSupportSearch] = useState('');
  const [supportStatusFilter, setSupportStatusFilter] = useState<string>('all');
  const [supportCategoryFilter, setSupportCategoryFilter] = useState<string>('all');
  const [creatingSupport, setCreatingSupport] = useState(false);
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);
  const [supportSubject, setSupportSubject] = useState('');
  const [supportDescription, setSupportDescription] = useState('');
  const [supportReply, setSupportReply] = useState<Record<string, string>>({});
  const [settingsForm, setSettingsForm] = useState({ name: '', legalEntityName: '', industry: '', website: '', primaryRepresentative: '', securityNotes: '' });
  const [savingSettings, setSavingSettings] = useState(false);

  const { pushToast } = useToast();
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'project_manager' | 'reviewer' | 'billing_manager' | 'viewer'>('project_manager');
  const [inviting, setInviting] = useState(false);

  async function handleCreateSupport(e: React.FormEvent) {
    e.preventDefault();
    if (supportSubject.trim().length < 3 || supportDescription.trim().length < 10) {
      pushToast({ tone: 'error', title: 'Invalid ticket', description: 'Subject (3+) and description (10+) are required.' });
      return;
    }
    setCreatingSupport(true);
    const res = await platformApiFetch<{ ticket: SupportTicket }>('/api/v1/companies/support', {
      method: 'POST',
      token: sessionToken,
      body: { subject: supportSubject.trim(), category: supportCategory, description: supportDescription.trim() },
    });
    setCreatingSupport(false);
    if (res.ok && res.data?.ticket) {
      setSupportTickets((prev) => [res.data!.ticket, ...prev]);
      setSupportSubject('');
      setSupportDescription('');
      setSupportCategory('general');
      setExpandedTicketId(res.data.ticket.id);
      pushToast({ tone: 'success', title: 'Support ticket submitted', description: res.data.ticket.referenceNumber });
    } else {
      pushToast({ tone: 'error', title: 'Unable to submit ticket', description: res.error?.message });
    }
  }

  async function handleSupportReply(ticketId: string) {
    const body = (supportReply[ticketId] || '').trim();
    if (body.length < 1) return;
    setSupportReply((prev) => ({ ...prev, [ticketId + ':sending']: '1' }));
    const res = await platformApiFetch<{ ticket: SupportTicket }>('/api/v1/companies/support/' + ticketId + '/replies', {
      method: 'POST',
      token: sessionToken,
      body: { body },
    });
    setSupportReply((prev) => {
      const next = { ...prev };
      delete next[ticketId + ':sending'];
      return next;
    });
    if (res.ok && res.data?.ticket) {
      setSupportTickets((prev) => prev.map((t) => (t.id === ticketId ? res.data!.ticket : t)));
      setSupportReply((prev) => ({ ...prev, [ticketId]: '' }));
      pushToast({ tone: 'success', title: 'Reply sent' });
    } else {
      pushToast({ tone: 'error', title: 'Reply failed', description: res.error?.message });
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    const res = await platformApiFetch<{ organization: CompanyOrganization }>('/api/v1/companies/settings', {
      method: 'PATCH',
      token: sessionToken,
      body: settingsForm,
    });
    setSavingSettings(false);
    if (res.ok && res.data?.organization) {
      setOrg(res.data.organization);
      pushToast({ tone: 'success', title: 'Organization settings saved' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to save settings', description: res.error?.message });
    }
  }

  async function handleMemberUpdate(memberId: string, patch: Record<string, string>) {
    const res = await platformApiFetch<{ member: OrganizationMember }>('/api/v1/companies/team/members/' + memberId, { method: 'PATCH', token: sessionToken, body: patch });
    if (res.ok && res.data?.member) {
      setMembers((prev) => prev.map((m) => (m.id === memberId ? res.data!.member : m)));
      pushToast({ tone: 'success', title: 'Team member updated' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to update member', description: res.error?.message });
    }
  }

  async function handleInviteAction(invitationId: string, action: 'revoke' | 'accept') {
    const res = await platformApiFetch('/api/v1/companies/team/invitations/' + invitationId + '/' + action, { method: 'POST', token: sessionToken });
    if (res.ok) {
      pushToast({ tone: 'success', title: action === 'accept' ? 'Invitation accepted' : 'Invitation revoked' });
      if (action === 'accept') window.location.reload();
      else setTeamInvites((prev) => prev.map((i) => (i.id === invitationId ? { ...i, status: 'revoked' } : i)));
    } else {
      pushToast({ tone: 'error', title: 'Invitation action failed', description: res.error?.message });
    }
  }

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
        token: sessionToken,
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
      const [orgRes, notifRes, supRes] = await Promise.all([
        platformApiFetch<{
          organization: CompanyOrganization;
          members: OrganizationMember[];
          invitations: CompanyTeamInvitation[];
        }>('/api/v1/companies/organization', { token: sessionToken }),
        platformApiFetch<{ notifications: CompanyNotificationItem[] }>(
          '/api/v1/companies/notifications',
          { token: sessionToken },
        ),
        platformApiFetch<{ tickets: typeof supportTickets }>('/api/v1/companies/support', { token: sessionToken }),
      ]);
      if (!cancelled) {
        setOrg(orgRes.data?.organization || null);
        setMembers(orgRes.data?.members || []);
        setTeamInvites(orgRes.data?.invitations || []);
        setNotifications(notifRes.data?.notifications || []);
        setSupportTickets(supRes.data?.tickets || []);
        const loaded = orgRes.data?.organization;
        if (loaded)
          setSettingsForm({
            name: loaded.name || '',
            legalEntityName: loaded.legalEntityName || '',
            industry: loaded.industry || '',
            website: loaded.website || '',
            primaryRepresentative: loaded.primaryRepresentative || '',
            securityNotes: loaded.securityNotes || '',
          });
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
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-4"><div className="text-xs text-[#737B91]">Total tickets</div><div className="text-xl font-bold text-[#192448]">{supportTickets.length}</div></div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-4"><div className="text-xs text-[#737B91]">Open</div><div className="text-xl font-bold text-[#192448]">{supportTickets.filter((t) => t.status !== 'resolved').length}</div></div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-4"><div className="text-xs text-[#737B91]">Awaiting support</div><div className="text-xl font-bold text-[#192448]">{supportTickets.filter((t) => t.status === 'submitted').length}</div></div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-4"><div className="text-xs text-[#737B91]">Resolved</div><div className="text-xl font-bold text-[#192448]">{supportTickets.filter((t) => t.status === 'resolved').length}</div></div>
          </div>
          <form onSubmit={handleCreateSupport} className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#3B63F5]" />
              <h2 className="font-display text-lg font-bold text-[#192448]">Create Support Ticket</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1"><span className="text-xs font-semibold">Subject</span><input type="text" required minLength={3} value={supportSubject} onChange={(e) => setSupportSubject(e.target.value)} placeholder="Subject" className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs" /></label>
              <label className="space-y-1"><span className="text-xs font-semibold">Category</span><select value={supportCategory} onChange={(e) => setSupportCategory(e.target.value as SupportTicket['category'])} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs"><option value="general">General</option><option value="assessment">Assessment</option><option value="account">Account</option><option value="project">Project</option><option value="task">Task</option><option value="compensation">Compensation</option><option value="verification">Verification</option></select></label>
            </div>
            <label className="space-y-1 block"><span className="text-xs font-semibold">Description</span><textarea required minLength={10} rows={3} value={supportDescription} onChange={(e) => setSupportDescription(e.target.value)} placeholder="Describe the issue..." className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs" /></label>
            <Button type="submit" variant="primary" size="sm" loading={creatingSupport}>Submit Support Ticket</Button>
          </form>
          <div className="flex flex-wrap gap-2 items-center">
            <input type="text" value={supportSearch} onChange={(e) => setSupportSearch(e.target.value)} placeholder="Search reference or subject" className="rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs" />
            <select value={supportStatusFilter} onChange={(e) => setSupportStatusFilter(e.target.value)} className="rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs"><option value="all">All statuses</option><option value="submitted">Submitted</option><option value="in_review">In review</option><option value="resolved">Resolved</option></select>
            <select value={supportCategoryFilter} onChange={(e) => setSupportCategoryFilter(e.target.value)} className="rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs"><option value="all">All categories</option><option value="general">General</option><option value="assessment">Assessment</option><option value="account">Account</option><option value="project">Project</option><option value="task">Task</option><option value="compensation">Compensation</option><option value="verification">Verification</option></select>
          </div>
          <div className="space-y-3">
            {supportTickets.filter((t) => {
              const q = supportSearch.trim().toLowerCase();
              if (q && !t.referenceNumber.toLowerCase().includes(q) && !t.subject.toLowerCase().includes(q)) return false;
              if (supportStatusFilter !== 'all' && t.status !== supportStatusFilter) return false;
              if (supportCategoryFilter !== 'all' && t.category !== supportCategoryFilter) return false;
              return true;
            }).length === 0 ? (
              <EmptyState icon={<HelpCircle className="w-6 h-6" />} title="No company support tickets" description="Create a ticket to contact Orvantis operations staff." />
            ) : supportTickets.filter((t) => {
              const q = supportSearch.trim().toLowerCase();
              if (q && !t.referenceNumber.toLowerCase().includes(q) && !t.subject.toLowerCase().includes(q)) return false;
              if (supportStatusFilter !== 'all' && t.status !== supportStatusFilter) return false;
              if (supportCategoryFilter !== 'all' && t.category !== supportCategoryFilter) return false;
              return true;
            }).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).map((t) => (
              <div key={t.id} className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2"><button type="button" onClick={() => setExpandedTicketId(expandedTicketId === t.id ? null : t.id)} className="font-bold text-[#192448] text-left">{t.referenceNumber} · {t.subject}</button><StatusTag label={t.status.replace(/_/g, ' ')} tone="lavender" /></div>
                <div className="text-[#737B91]">{t.category.replace(/_/g, ' ')} · Updated {new Date(t.updatedAt).toLocaleString()}</div>
                {expandedTicketId === t.id && (
                  <div className="space-y-2 pt-2 border-t border-[#ECECF5]">
                    <p className="text-[#737B91]">{t.description}</p>
                    {(t.responses || []).map((r) => (<div key={r.id} className="rounded-xl bg-[#F8F8FF] p-2"><strong>{r.author}:</strong> {r.body}</div>))}
                    {t.status !== 'resolved' && (
                      <div className="flex gap-2">
                        <input type="text" value={supportReply[t.id] || ''} onChange={(e) => setSupportReply((prev) => ({ ...prev, [t.id]: e.target.value }))} placeholder="Reply to support..." className="flex-1 rounded-xl border border-[#ECECF5] px-3 py-1.5" />
                        <Button variant="secondary" size="sm" onClick={() => handleSupportReply(t.id)} loading={Boolean(supportReply[t.id + ':sending'])}>Reply</Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : section === 'settings' ? (
        org ? (
          <form onSubmit={handleSaveSettings} className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#192448]">Organization Configuration</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1"><span className="text-xs font-semibold">Company Name</span><input type="text" value={settingsForm.name} onChange={(e) => setSettingsForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></label>
              <label className="space-y-1"><span className="text-xs font-semibold">Legal Entity Name</span><input type="text" value={settingsForm.legalEntityName} onChange={(e) => setSettingsForm((f) => ({ ...f, legalEntityName: e.target.value }))} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></label>
              <label className="space-y-1"><span className="text-xs font-semibold">Primary Representative</span><input type="text" value={settingsForm.primaryRepresentative} onChange={(e) => setSettingsForm((f) => ({ ...f, primaryRepresentative: e.target.value }))} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></label>
              <label className="space-y-1"><span className="text-xs font-semibold">Industry</span><input type="text" value={settingsForm.industry} onChange={(e) => setSettingsForm((f) => ({ ...f, industry: e.target.value }))} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></label>
              <label className="space-y-1"><span className="text-xs font-semibold">Website</span><input type="url" value={settingsForm.website} onChange={(e) => setSettingsForm((f) => ({ ...f, website: e.target.value }))} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></label>
              <label className="space-y-1"><span className="text-xs font-semibold">Security / Confidentiality Notes</span><input type="text" value={settingsForm.securityNotes} onChange={(e) => setSettingsForm((f) => ({ ...f, securityNotes: e.target.value }))} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></label>
            </div>
            <Button type="submit" variant="primary" size="sm" loading={savingSettings}>Save Organization Settings</Button>
          </form>
        ) : <LoadingState label="Loading organization settings..." />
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
                <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#192448]">{m.fullName}</div>
                    <div className="text-[#737B91]">{m.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select value={m.role} onChange={(e) => handleMemberUpdate(m.id, { role: e.target.value })} className="rounded-lg border border-[#ECECF5] bg-[#F8F8FF] px-2 py-1 text-xs">
                      {['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer'].map((r) => (<option key={r} value={r}>{r.replace(/_/g, ' ')}</option>))}
                    </select>
                    <Button variant="secondary" size="sm" onClick={() => handleMemberUpdate(m.id, { status: m.status === 'suspended' ? 'active' : 'suspended' })}>{m.status === 'suspended' ? 'Reactivate' : 'Suspend'}</Button>
                  </div>
                </div>
              ))}
              {teamInvites.map((inv) => (
                <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-[#4C5570]">{inv.email} ({inv.status} Invite)</div>
                  <div className="flex items-center gap-2">
                    <StatusTag label={inv.role.replace(/_/g, ' ')} tone="warning" />
                    {inv.status === 'pending' && (<Button variant="secondary" size="sm" onClick={() => handleInviteAction(inv.id, 'revoke')}>Revoke</Button>)}
                    {inv.status === 'pending' && user?.email?.toLowerCase() === inv.email.toLowerCase() && (<Button variant="primary" size="sm" onClick={() => handleInviteAction(inv.id, 'accept')}>Accept</Button>)}
                  </div>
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
