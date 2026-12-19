import React, { useEffect, useState } from 'react';
import { AdminShell } from '../../components/admin/AdminShell';
import { Button } from '../../components/buttons/Button';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';

interface ContactSubmission {
  id: string;
  referenceId: string;
  fullName: string;
  email: string;
  organizationName: string;
  topic: string;
  country: string;
  message: string;
  status: 'new' | 'reviewed' | 'closed';
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function AdminContactSubmissionsPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [items, setItems] = useState<ContactSubmission[]>([]);
  const [filter, setFilter] = useState<'all' | 'new' | 'reviewed' | 'closed'>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    const query = filter === 'all' ? '' : `?status=${filter}`;
    const res = await platformApiFetch<{ submissions: ContactSubmission[] }>(
      `/api/v1/admin/contact-submissions${query}`,
      { token: sessionToken },
    );
    if (res.ok && res.data?.submissions) {
      setItems(res.data.submissions);
    } else {
      setLoadError(res.error?.message || 'Unable to load contact submissions.');
      if (res.error?.code === 'unauthorized' || res.error?.code === 'http_401') {
        pushToast({ tone: 'error', title: 'Session expired', description: 'Please sign in again.' });
      } else if (res.error?.code === 'forbidden' || res.error?.code === 'http_403') {
        pushToast({ tone: 'error', title: 'Access denied', description: 'Administrator role required.' });
      } else {
        pushToast({ tone: 'error', title: 'Load failed', description: res.error?.message });
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken, filter]);

  const handleStatus = async (item: ContactSubmission, status: 'reviewed' | 'closed') => {
    if (updatingId) return;
    setUpdatingId(item.id);
    const res = await platformApiFetch<{ submission: ContactSubmission }>(
      `/api/v1/admin/contact-submissions/${item.id}`,
      { method: 'PATCH', token: sessionToken, body: { status, expectedUpdatedAt: item.updatedAt } },
    );
    if (res.ok && res.data?.submission) {
      setItems((prev) => prev.map((x) => (x.id === item.id ? res.data!.submission : x)));
      pushToast({ tone: 'success', title: 'Submission updated' });
    } else if (res.error?.code === 'conflict' || res.error?.code === 'http_409') {
      pushToast({ tone: 'error', title: 'Conflict', description: 'Record changed since loaded. Refreshing.' });
      void load();
    } else {
      pushToast({ tone: 'error', title: 'Update failed', description: res.error?.message });
    }
    setUpdatingId(null);
  };

  const handleReopen = async (item: ContactSubmission) => {
    if (updatingId) return;
    setUpdatingId(item.id);
    const res = await platformApiFetch<{ submission: ContactSubmission }>(
      `/api/v1/admin/contact-submissions/${item.id}/reopen`,
      { method: 'POST', token: sessionToken, body: { expectedUpdatedAt: item.updatedAt } },
    );
    if (res.ok && res.data?.submission) {
      setItems((prev) => prev.map((x) => (x.id === item.id ? res.data!.submission : x)));
      pushToast({ tone: 'success', title: 'Submission reopened' });
    } else if (res.error?.code === 'conflict' || res.error?.code === 'http_409') {
      pushToast({ tone: 'error', title: 'Conflict', description: 'Record changed since loaded. Refreshing.' });
      void load();
    } else {
      pushToast({ tone: 'error', title: 'Reopen failed', description: res.error?.message });
    }
    setUpdatingId(null);
  };

  const statusBadge = (s: ContactSubmission['status']) => {
    const styles: Record<ContactSubmission['status'], string> = {
      new: 'bg-blue-50 text-blue-700 border-blue-200',
      reviewed: 'bg-amber-50 text-amber-700 border-amber-200',
      closed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
    return `inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${styles[s]}`;
  };

  return (
    <AdminShell title="Contact Submissions" subtitle="Persistent public contact enquiries captured from /contact.">
      <div className="flex gap-2 mb-4">
        {(['all', 'new', 'reviewed', 'closed'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${filter === f ? 'bg-[#4055F5] text-white border-[#4055F5]' : 'bg-white text-[#737B91] border-[#ECECF5]'}`}
          >
            {f}
          </button>
        ))}
        <button
          onClick={() => void load()}
          className="px-3 py-1.5 rounded-xl text-xs font-medium border bg-white text-[#737B91] border-[#ECECF5]"
        >
          Refresh
        </button>
      </div>
      {loading ? (
        <LoadingState label="Loading contact submissions..." />
      ) : loadError ? (
        <div className="rounded-2xl bg-white border border-red-200 p-8 text-center text-xs text-red-600">
          {loadError}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center text-xs text-[#737B91]">
          No contact submissions.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((s) => (
            <div key={s.id} className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#192448]">{s.fullName} · {s.email}</span>
                <span className="text-[11px] font-mono-data text-[#737B91]">{s.referenceId} · {new Date(s.createdAt).toLocaleString()}</span>
              </div>
              <div className="text-xs text-[#737B91]">{s.topic} · {s.country}{s.organizationName ? ` · ${s.organizationName}` : ''}</div>
              <p className="text-xs text-[#475577] whitespace-pre-wrap">{s.message}</p>
              <div className="flex flex-wrap gap-2 pt-1 items-center">
                <span className={statusBadge(s.status)}>{s.status}</span>
                {s.status === 'new' && (
                  <Button size="sm" variant="secondary" disabled={updatingId === s.id} onClick={() => handleStatus(s, 'reviewed')}>
                    Mark Reviewed
                  </Button>
                )}
                {s.status === 'reviewed' && (
                  <>
                    <Button size="sm" variant="secondary" disabled={updatingId === s.id} onClick={() => handleStatus(s, 'closed')}>
                      Close
                    </Button>
                    <Button size="sm" variant="secondary" disabled={updatingId === s.id} onClick={() => handleReopen(s)}>
                      Reopen
                    </Button>
                  </>
                )}
                {s.status === 'closed' && (
                  <Button size="sm" variant="secondary" disabled={updatingId === s.id} onClick={() => handleReopen(s)}>
                    Reopen
                  </Button>
                )}
                {s.reviewedAt && (
                  <span className="text-[11px] text-[#737B91] self-center">
                    Reviewed {new Date(s.reviewedAt).toLocaleString()}{s.reviewedBy ? ` by ${s.reviewedBy}` : ''}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}