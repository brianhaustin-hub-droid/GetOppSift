import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Database,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  CompanyAnalyticsSummary,
  CompanyDataset,
} from '../../types/platformExtended';

interface DatasetListResponse {
  datasets: CompanyDataset[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  filterOptions: {
    projects: Array<{ id: string; title: string }>;
    statuses: string[];
  };
  storage: {
    configured: boolean;
    fileUploadsAvailable: boolean;
    structuredContentAvailable: boolean;
    notice: string;
  };
}

const STORAGE_NOTICE =
  'Dataset records store metadata only. Cloud file storage is not configured, so files cannot be uploaded or downloaded.';

function datasetStatusTone(status: CompanyDataset['status']): 'info' | 'success' | 'neutral' {
  if (status === 'schema_validated') return 'success';
  if (status === 'archived') return 'neutral';
  return 'info';
}

export function CompanyDataPages() {
  const { datasetId } = useParams();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [datasets, setDatasets] = useState<CompanyDataset[]>([]);
  const [meta, setMeta] = useState<DatasetListResponse | null>(null);
  const [q, setQ] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('created_desc');
  const [page, setPage] = useState(1);

  // Create form
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [dataTypes, setDataTypes] = useState('Text, Prompts and completions');
  const [schemaSummary, setSchemaSummary] = useState('{ input: string, target_rubric: string }');
  const [itemCount, setItemCount] = useState(100);
  const [retentionDays, setRetentionDays] = useState(90);
  const [piiRedactionPolicy, setPiiRedactionPolicy] = useState(
    'Redacted prior to contributor task allocation.',
  );
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Detail/edit
  const [detail, setDetail] = useState<CompanyDataset | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [edit, setEdit] = useState<CompanyDataset | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (projectFilter) params.set('projectId', projectFilter);
      if (statusFilter) params.set('status', statusFilter);
      params.set('sort', sort);
      params.set('page', String(page));
      params.set('pageSize', '10');
      const res = await platformApiFetch<DatasetListResponse>(
        `/api/v1/companies/datasets?${params.toString()}`,
        { token: sessionToken },
      );
      if (cancelled) return;
      if (!res.ok || !res.data) {
        setError(res.error?.message || 'Unable to load datasets.');
        setLoading(false);
        return;
      }
      setDatasets(res.data.datasets || []);
      setMeta(res.data);
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, q, projectFilter, statusFilter, sort, page, reloadKey]);

  useEffect(() => {
    if (!datasetId) {
      setDetail(null);
      setEdit(null);
      setDetailError(null);
      return;
    }
    let cancelled = false;
    async function loadDetail() {
      setDetailLoading(true);
      setDetailError(null);
      const res = await platformApiFetch<{ dataset: CompanyDataset }>(
        `/api/v1/companies/datasets/${datasetId}`,
        { token: sessionToken },
      );
      if (cancelled) return;
      if (!res.ok || !res.data) {
        setDetailError(res.error?.message || 'Dataset not found.');
        setDetail(null);
        setEdit(null);
      } else {
        setDetail(res.data.dataset);
        setEdit(res.data.dataset);
      }
      setDetailLoading(false);
    }
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [datasetId, sessionToken, reloadKey]);

  const projectOptions = useMemo(() => meta?.filterOptions.projects || [], [meta]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    if (name.trim().length < 2) {
      setCreateError('Dataset name must be at least 2 characters.');
      return;
    }
    const types = dataTypes
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (types.length === 0) {
      setCreateError('Add at least one data type.');
      return;
    }
    if (schemaSummary.trim().length < 5) {
      setCreateError('Schema summary must be at least 5 characters.');
      return;
    }
    setCreating(true);
    const res = await platformApiFetch<{ dataset: CompanyDataset }>('/api/v1/companies/datasets', {
      method: 'POST',
      token: sessionToken,
      body: {
        name: name.trim(),
        projectId: projectId || null,
        dataTypes: types,
        schemaSummary: schemaSummary.trim(),
        itemCount: Number.isFinite(itemCount) ? Math.max(0, Math.trunc(itemCount)) : 0,
        retentionDays: Number.isFinite(retentionDays) ? Math.max(1, Math.trunc(retentionDays)) : 90,
        piiRedactionPolicy: piiRedactionPolicy.trim(),
      },
    });
    setCreating(false);
    if (res.ok && res.data?.dataset) {
      setDatasets((prev) => [res.data!.dataset, ...prev]);
      setName('');
      setProjectId('');
      pushToast({ tone: 'success', title: 'Dataset metadata registered' });
      setReloadKey((k) => k + 1);
    } else {
      setCreateError(res.error?.message || 'Unable to register dataset.');
      pushToast({
        tone: 'error',
        title: 'Dataset registration failed',
        description: res.error?.message,
      });
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || !detail) return;
    setEditError(null);
    setSavingEdit(true);
    const res = await platformApiFetch<{ dataset: CompanyDataset }>(
      `/api/v1/companies/datasets/${detail.id}`,
      {
        method: 'PATCH',
        token: sessionToken,
        body: {
          name: edit.name,
          projectId: edit.projectId || null,
          dataTypes: edit.dataTypes,
          schemaSummary: edit.schemaSummary,
          itemCount: edit.itemCount,
          retentionDays: edit.retentionDays,
          piiRedactionPolicy: edit.piiRedactionPolicy,
        },
      },
    );
    setSavingEdit(false);
    if (res.ok && res.data?.dataset) {
      setDetail(res.data.dataset);
      setEdit(res.data.dataset);
      pushToast({ tone: 'success', title: 'Dataset updated' });
      setReloadKey((k) => k + 1);
    } else {
      setEditError(res.error?.message || 'Unable to update dataset.');
      pushToast({ tone: 'error', title: 'Dataset update failed', description: res.error?.message });
    }
  }

  async function handleLifecycle(nextStatus: 'schema_validated' | 'archived') {
    if (!detail) return;
    setEditError(null);
    const res = await platformApiFetch<{ dataset: CompanyDataset }>(
      `/api/v1/companies/datasets/${detail.id}`,
      {
        method: 'PATCH',
        token: sessionToken,
        body: { status: nextStatus },
      },
    );
    if (res.ok && res.data?.dataset) {
      setDetail(res.data.dataset);
      setEdit(res.data.dataset);
      pushToast({
        tone: 'success',
        title: nextStatus === 'archived' ? 'Dataset archived' : 'Dataset schema validated',
      });
      setReloadKey((k) => k + 1);
    } else {
      setEditError(res.error?.message || 'Unable to update dataset status.');
      pushToast({ tone: 'error', title: 'Status update failed', description: res.error?.message });
    }
  }

  if (datasetId) {
    return (
      <CompanyShell
        title={detail ? detail.name : 'Dataset Details'}
        breadcrumbs={[
          { label: 'Company', href: '/company/dashboard' },
          { label: 'Datasets', href: '/company/data' },
          { label: detail ? detail.name : 'Details' },
        ]}
        subtitle="Inspect registered dataset metadata, project association, schema summary and retention policy."
      >
        <Link
          to="/company/data"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to datasets
        </Link>
        {detailLoading ? (
          <LoadingState label="Loading dataset details..." />
        ) : detailError ? (
          <ErrorState message={detailError} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : detail && edit ? (
          <div className="space-y-6">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#192448]">{detail.name}</h2>
                <StatusTag
                  label={`${detail.version} · ${detail.status.replace(/_/g, ' ')}`}
                  tone={datasetStatusTone(detail.status)}
                />
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#192448]">
                <div>
                  <dt className="text-[#737B91]">Owner organization</dt>
                  <dd className="font-semibold">{detail.organizationId}</dd>
                </div>
                <div>
                  <dt className="text-[#737B91]">Project</dt>
                  <dd className="font-semibold">
                    {detail.projectId ? (
                      <Link
                        to={`/company/projects/${detail.projectId}`}
                        className="text-[#3B63F5] hover:underline"
                      >
                        {detail.projectTitle || detail.projectId}
                      </Link>
                    ) : (
                      'Unassigned Dataset Inventory'
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#737B91]">Item count</dt>
                  <dd className="font-semibold">{detail.itemCount}</dd>
                </div>
                <div>
                  <dt className="text-[#737B91]">Retention</dt>
                  <dd className="font-semibold">{detail.retentionDays} days</dd>
                </div>
                <div>
                  <dt className="text-[#737B91]">Created</dt>
                  <dd className="font-semibold">{new Date(detail.createdAt).toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-[#737B91]">Updated</dt>
                  <dd className="font-semibold">
                    {new Date(detail.updatedAt || detail.createdAt).toLocaleString()}
                  </dd>
                </div>
              </dl>
              <div>
                <div className="text-xs text-[#737B91] mb-1">Schema summary</div>
                <pre className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs font-mono-data text-[#192448] overflow-x-auto">
                  {detail.schemaSummary}
                </pre>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs text-[#4C5570]">
                <span className="font-semibold text-[#192448]">PII redaction policy:</span>{' '}
                {detail.piiRedactionPolicy}
              </div>
              {detail && (
                <DatasetFilesPanel datasetId={detail.id} sessionToken={sessionToken} />
              )}
            </div>

            {detail.status !== 'archived' ? (
              <form
                onSubmit={handleSaveEdit}
                className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">Edit Dataset Metadata</h2>
                {editError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                    {editError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[#192448]">Dataset name</span>
                    <input
                      aria-label="Edit dataset name"
                      value={edit.name}
                      onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[#192448]">Associated project</span>
                    <select
                      aria-label="Edit dataset project"
                      value={edit.projectId || ''}
                      onChange={(e) => {
                        const nextProjectId = e.target.value || null;
                        const project = projectOptions.find((p) => p.id === nextProjectId);
                        setEdit({
                          ...edit,
                          projectId: nextProjectId,
                          projectTitle: project?.title || 'Unassigned Dataset Inventory',
                        });
                      }}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                    >
                      <option value="">Unassigned</option>
                      {projectOptions.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[#192448]">Item count</span>
                    <input
                      type="number"
                      min={0}
                      aria-label="Edit item count"
                      value={edit.itemCount}
                      onChange={(e) => setEdit({ ...edit, itemCount: Number(e.target.value) || 0 })}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[#192448]">Retention days</span>
                    <input
                      type="number"
                      min={1}
                      aria-label="Edit retention days"
                      value={edit.retentionDays}
                      onChange={(e) =>
                        setEdit({ ...edit, retentionDays: Number(e.target.value) || 1 })
                      }
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">
                    Data types (comma separated)
                  </span>
                  <input
                    aria-label="Edit data types"
                    value={edit.dataTypes.join(', ')}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        dataTypes: e.target.value
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">Schema summary</span>
                  <textarea
                    rows={2}
                    aria-label="Edit schema summary"
                    value={edit.schemaSummary}
                    onChange={(e) => setEdit({ ...edit, schemaSummary: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs font-mono-data text-[#192448]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">PII redaction policy</span>
                  <input
                    aria-label="Edit PII redaction policy"
                    value={edit.piiRedactionPolicy}
                    onChange={(e) => setEdit({ ...edit, piiRedactionPolicy: e.target.value })}
                    className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="primary" size="sm" loading={savingEdit}>
                    Save Dataset Changes
                  </Button>
                  {detail.status === 'registered_metadata' && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleLifecycle('schema_validated')}
                    >
                      Mark Schema Validated
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleLifecycle('archived')}
                  >
                    Archive Dataset
                  </Button>
                </div>
              </form>
            ) : (
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 text-sm text-[#737B91]">
                This dataset is archived and read-only.
              </div>
            )}
          </div>
        ) : (
          <EmptyState
            icon={<Database className="w-6 h-6" />}
            title="Dataset not found"
            description="This dataset does not exist in your organization."
          />
        )}
      </CompanyShell>
    );
  }

  return (
    <CompanyShell
      title="Datasets & Data Assets"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Datasets' },
      ]}
      subtitle="Track registered evaluation dataset schemas, project associations, version tags and retention policies."
    >
      <div className="space-y-6">
        {meta?.storage?.configured === false && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
          <span className="font-semibold">File storage unavailable:</span> {meta.storage.notice}
        </div>
      )}

        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-[#192448]">
            Register Dataset Specification
          </h2>
          {createError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {createError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Dataset name</span>
              <input
                aria-label="Dataset name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dataset name..."
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Associated project</span>
              <select
                aria-label="Dataset project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
              >
                <option value="">Unassigned</option>
                {projectOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Item count</span>
              <input
                aria-label="Item count"
                type="number"
                min={0}
                value={itemCount}
                onChange={(e) => setItemCount(Number(e.target.value) || 0)}
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Retention days</span>
              <input
                aria-label="Retention days"
                type="number"
                min={1}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value) || 1)}
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#192448]">Data types (comma separated)</span>
            <input
              aria-label="Data types"
              type="text"
              value={dataTypes}
              onChange={(e) => setDataTypes(e.target.value)}
              className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#192448]">Schema summary</span>
            <input
              aria-label="Schema summary"
              type="text"
              value={schemaSummary}
              onChange={(e) => setSchemaSummary(e.target.value)}
              className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-xs font-mono-data text-[#192448]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#192448]">PII redaction policy</span>
            <input
              aria-label="PII redaction policy"
              type="text"
              value={piiRedactionPolicy}
              onChange={(e) => setPiiRedactionPolicy(e.target.value)}
              className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
            />
          </label>
          <Button type="submit" variant="primary" size="sm" loading={creating}>
            <Plus className="w-3.5 h-3.5" />
            Register Dataset Metadata
          </Button>
        </form>

        <div className="flex flex-wrap gap-2 items-center">
          <label className="relative flex-1 min-w-[180px]">
            <span className="sr-only">Search datasets</span>
            <Search className="w-4 h-4 text-[#737B91] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setPage(1);
                setQ(e.target.value);
              }}
              placeholder="Search datasets..."
              className="w-full rounded-xl border border-[#ECECF5] bg-white pl-9 pr-3 py-2 text-xs text-[#192448]"
            />
          </label>
          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => {
              setPage(1);
              setProjectFilter(e.target.value);
            }}
            className="rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs text-[#192448]"
          >
            <option value="">All projects</option>
            {projectOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs text-[#192448]"
          >
            <option value="">All statuses</option>
            <option value="registered_metadata">registered metadata</option>
            <option value="schema_validated">schema validated</option>
            <option value="archived">archived</option>
          </select>
          <select
            aria-label="Sort datasets"
            value={sort}
            onChange={(e) => {
              setPage(1);
              setSort(e.target.value);
            }}
            className="rounded-xl border border-[#ECECF5] bg-white px-3 py-2 text-xs text-[#192448]"
          >
            <option value="created_desc">Newest first</option>
            <option value="created_asc">Oldest first</option>
            <option value="name_asc">Name A–Z</option>
            <option value="name_desc">Name Z–A</option>
            <option value="items_desc">Most items</option>
          </select>
        </div>

        {loading ? (
          <LoadingState label="Loading dataset inventory..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : datasets.length === 0 ? (
          <EmptyState
            icon={<Database className="w-6 h-6" />}
            title="No datasets registered yet"
            description="Register dataset schemas and retention terms above to link them to evaluation batches. Try clearing search or filters."
          />
        ) : (
          <div className="space-y-3">
            <div className="text-xs text-[#737B91]">
              Showing {datasets.length} of {meta?.total ?? datasets.length} registered datasets
            </div>
            {datasets.map((ds) => (
              <div
                key={ds.id}
                className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-base font-bold text-[#192448]">{ds.name}</div>
                  <StatusTag
                    label={`${ds.version} · ${ds.status.replace(/_/g, ' ')}`}
                    tone={datasetStatusTone(ds.status)}
                  />
                </div>
                <div className="text-xs text-[#737B91]">
                  {ds.projectId ? ds.projectTitle : 'Unassigned Dataset Inventory'} · {ds.itemCount}{' '}
                  items · Retention: {ds.retentionDays} days · Created{' '}
                  {new Date(ds.createdAt).toLocaleDateString()} · Updated{' '}
                  {new Date(ds.updatedAt || ds.createdAt).toLocaleDateString()}
                </div>
                <pre className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs font-mono-data text-[#192448] overflow-x-auto">
                  {ds.schemaSummary}
                </pre>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/company/data/${ds.id}`}
                    className="text-xs font-semibold text-[#3B63F5] hover:underline"
                  >
                    Open dataset details
                  </Link>
                  {ds.projectId && (
                    <Link
                      to={`/company/projects/${ds.projectId}`}
                      className="text-xs font-semibold text-[#7143EC] hover:underline"
                    >
                      View related project
                    </Link>
                  )}
                </div>
              </div>
            ))}
            {meta && meta.totalPages > 1 && (
              <div className="flex items-center gap-3 text-xs">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="text-[#737B91]">
                  Page {meta.page} of {meta.totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </CompanyShell>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

interface DatasetFile {
  id: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

function DatasetFilesPanel({ datasetId, sessionToken }: { datasetId: string; sessionToken: string | null }) {
  const { pushToast } = useToast();
  const [files, setFiles] = useState<DatasetFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await platformApiFetch<{ files: DatasetFile[]; storage?: { configured: boolean } }>(
      `/api/v1/companies/datasets/${datasetId}/files`,
      { token: sessionToken },
    );
    if (res.ok && res.data) {
      setFiles(res.data.files || []);
      setConfigured(res.data.storage?.configured ?? false);
    } else {
      // Fail closed: when the files endpoint cannot confirm storage, show the
      // honest unavailable state instead of upload controls.
      setConfigured(false);
    }
    setLoading(false);
  }, [datasetId, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const b64 = await fileToBase64(file);
      const res = await platformApiFetch<{ file: DatasetFile }>(
        `/api/v1/companies/datasets/${datasetId}/files`,
        {
          method: 'POST',
          token: sessionToken,
          body: { filename: file.name, contentType: file.type || 'application/octet-stream', dataBase64: b64 },
        },
      );
      if (res.ok) {
        pushToast({ tone: 'success', title: 'File uploaded' });
        await load();
      } else {
        pushToast({ tone: 'error', title: 'Upload failed', description: res.error?.message });
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleDownload(fileId: string) {
    const res = await platformApiFetch<{ url: string }>(`/api/v1/files/${fileId}/download`, { token: sessionToken });
    if (res.ok && res.data?.url) {
      window.open(res.data.url, '_blank', 'noopener');
    } else {
      pushToast({ tone: 'error', title: 'Download failed', description: res.error?.message });
    }
  }

  async function handleDelete(fileId: string) {
    const res = await platformApiFetch(`/api/v1/files/${fileId}`, { method: 'DELETE', token: sessionToken });
    if (res.ok) {
      pushToast({ tone: 'success', title: 'File deleted' });
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Delete failed', description: res.error?.message });
    }
  }

  if (configured === false) {
    return (
      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
        <span className="font-semibold">Storage unavailable:</span> Cloud file storage is not configured.
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-bold text-[#192448]">Dataset Files</h2>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3B63F5] cursor-pointer">
          <input type="file" className="hidden" onChange={handleUpload} disabled={uploading} />
          <span className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5">
            {uploading ? 'Uploading...' : 'Upload file'}
          </span>
        </label>
      </div>
      {loading ? (
        <div className="text-xs text-[#737B91]">Loading files...</div>
      ) : files.length === 0 ? (
        <div className="text-xs text-[#737B91]">No files uploaded yet.</div>
      ) : (
        <ul className="space-y-2">
          {files.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-[#192448] truncate">{f.originalFilename}</div>
                <div className="text-[#737B91]">
                  {f.contentType} · {f.sizeBytes} bytes · {new Date(f.createdAt).toLocaleString()}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" className="text-[#3B63F5] hover:underline" onClick={() => handleDownload(f.id)}>
                  Download
                </button>
                <button type="button" className="text-rose-600 hover:underline" onClick={() => handleDelete(f.id)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CompanyAnalyticsPage() {
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [summary, setSummary] = useState<CompanyAnalyticsSummary | null>(null);
  const [period, setPeriod] = useState('current');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState('');
  const [domain, setDomain] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      params.set('period', period);
      if (period === 'custom') {
        if (from) params.set('from', from);
        if (to) params.set('to', to);
      }
      if (projectId) params.set('projectId', projectId);
      if (status) params.set('status', status);
      if (domain) params.set('domain', domain);
      const res = await platformApiFetch<{ summary: CompanyAnalyticsSummary }>(
        `/api/v1/companies/analytics?${params.toString()}`,
        { token: sessionToken },
      );
      if (cancelled) return;
      if (!res.ok || !res.data?.summary) {
        setError(res.error?.message || 'Unable to load analytics.');
        setSummary(null);
      } else {
        setSummary(res.data.summary);
      }
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, period, from, to, projectId, status, domain, reloadKey]);

  const metrics = summary?.metrics;

  return (
    <CompanyShell
      title="Company Analytics"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Analytics' },
      ]}
      subtitle="Operational metrics calculated on the server from recorded projects, tasks, assignments, submissions, reviews and datasets."
    >
      <div className="space-y-6">
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3">
          <div className="flex flex-wrap gap-3 items-end">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Date range</span>
              <select
                aria-label="Date range"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
              >
                <option value="current">Current period (last 30 days)</option>
                <option value="previous">Previous 30 days</option>
                <option value="custom">Custom range</option>
                <option value="all">All recorded time</option>
              </select>
            </label>
            {period === 'custom' && (
              <>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">From date</span>
                  <input
                    type="date"
                    aria-label="From date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#192448]">To date</span>
                  <input
                    type="date"
                    aria-label="To date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
                  />
                </label>
              </>
            )}
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Project filter</span>
              <select
                aria-label="Project filter"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
              >
                <option value="">All projects</option>
                {(summary?.filterOptions.projects || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Project status</span>
              <select
                aria-label="Project status filter"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
              >
                <option value="">All statuses</option>
                {['draft', 'submitted', 'under_review', 'active', 'paused', 'completed', 'archived'].map(
                  (s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Domain / category</span>
              <select
                aria-label="Domain filter"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
              >
                <option value="">All domains</option>
                {(summary?.filterOptions.domains || []).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {summary && (
            <div className="text-xs text-[#737B91]">
              Period: {summary.period.label}
              {summary.period.from ? ` · ${new Date(summary.period.from).toLocaleDateString()}` : ''}
              {summary.period.to ? ` → ${new Date(summary.period.to).toLocaleDateString()}` : ''}
            </div>
          )}
        </div>

        <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/25 p-4 text-xs text-[#192448]">
          {summary?.financialNotice ||
            'Billable activity and revenue are not shown because no payment provider or usage ledger is configured. Approval is not payment.'}
        </div>

        {loading ? (
          <LoadingState label="Computing workspace analytics..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : !summary || !metrics ? (
          <ErrorState message="Analytics summary unavailable." onRetry={() => setReloadKey((k) => k + 1)} />
        ) : (
          <>
            {!summary.hasData && (
              <EmptyState
                icon={<BarChart3 className="w-6 h-6" />}
                title="No recorded data for this selection"
                description="No projects, tasks, submissions, reviews or datasets match this period and filter combination. Insufficient data to show trends."
              />
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {(
                [
                  ['Total projects', metrics.projectsTotal],
                  ['Active projects', metrics.projectsActive],
                  ['Completed projects', metrics.projectsCompleted],
                  ['Tasks created', metrics.tasksCreated],
                  ['Tasks in progress', metrics.tasksInProgress],
                  ['Tasks completed', metrics.tasksCompleted],
                  ['Contributor assignments', metrics.contributorAssignments],
                  ['Submissions', metrics.submissionsTotal],
                  ['Submitted deliverables', metrics.submittedDeliverables],
                  ['Approved deliverables', metrics.approvedDeliverables],
                  ['Pending reviews', metrics.pendingReviews],
                  ['Revision requests', metrics.revisionRequests],
                  ['Datasets', metrics.datasetsTotal],
                  ['Archived datasets', metrics.datasetsArchived],
                ] as Array<[string, number]>
              ).map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-white border border-[#ECECF5] p-4">
                  <div className="text-xs text-[#737B91]">{label}</div>
                  <div className="font-mono-data text-2xl font-bold text-[#192448] mt-1">
                    {value}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#3B63F5]" />
                  Projects by Status
                </h2>
                {metrics.projectsByStatus.length === 0 ? (
                  <p className="text-sm text-[#737B91]">
                    No projects in this period and filter selection.
                  </p>
                ) : (
                  <div className="space-y-3 max-w-xl">
                    {metrics.projectsByStatus.map((row) => {
                      const pct = Math.round(
                        (row.count / Math.max(1, metrics.projectsTotal)) * 100,
                      );
                      return (
                        <div key={row.status} className="space-y-1 text-xs">
                          <div className="flex justify-between font-medium text-[#192448]">
                            <span>{row.status.replace(/_/g, ' ')}</span>
                            <span className="font-mono-data">
                              {row.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-[#F8F8FF] border border-[#ECECF5] overflow-hidden">
                            <div
                              className="h-full bg-[#3B63F5]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#7143EC]" />
                  Review Outcome Distribution
                </h2>
                {summary.reviewDistribution.every((r) => r.count === 0) ? (
                  <p className="text-sm text-[#737B91]">
                    No deliverable reviews recorded in this period and filter selection.
                  </p>
                ) : (
                  <div className="space-y-3 max-w-xl">
                    {summary.reviewDistribution.map((row) => {
                      const totalReviews = summary.reviewDistribution.reduce(
                        (acc, r) => acc + r.count,
                        0,
                      );
                      const pct = Math.round((row.count / Math.max(1, totalReviews)) * 100);
                      return (
                        <div key={row.status} className="space-y-1 text-xs">
                          <div className="flex justify-between font-medium text-[#192448]">
                            <span>{row.label}</span>
                            <span className="font-mono-data">
                              {row.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-[#F8F8FF] border border-[#ECECF5] overflow-hidden">
                            <div
                              className="h-full bg-[#7143EC]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Refresh control for explicit retry after transient errors */}
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5] hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh analytics
            </button>
          </>
        )}
      </div>
    </CompanyShell>
  );
}
