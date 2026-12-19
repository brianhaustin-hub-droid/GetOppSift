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
}

export function AdminContactSubmissionsPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ContactSubmission[]>([]);
  const [filter, setFilter] = useState<'all' | 'new' | 'reviewed' | 'closed'>('all');

  const load = async () => {
    setLoading(true);
    const query = filter === 'all' ? '' : `?status=${filter}`;
    const res = await platformApiFetch<{ submissions: ContactSubmission[] }>(
      `/api/v1/admin/contact-submissions${query}`,
      { token: sessionToken },
    );
    if (res.ok && res.data?.submissions) setItems(res.data.submissions);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken, filter]);

  const handleStatus = async (id: string, status: 'new' | 'reviewed' | 'closed') => {
    const res = await platformApiFetch<{ submission: ContactSubmission }>(
      `/api/v1/admin/contact-submissions/${id}`,
      { method: 'PATCH', token: sessionToken, body: { status } },
    );
    if (res.ok && res.data?.submission) {
      setItems((prev) => prev.map((x) => (x.id === id ? res.data!.submission : x)));
      pushToast({ tone: 'success', title: 'Submission updated' });
    } else {
      pushToast({ tone: 'error', title: 'Update failed', description: res.error?.message });
    }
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
      </div>
      {loading ? (
        <LoadingState label="Loading contact submissions..." />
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
              <div className="flex gap-2 pt-1">
                <Button size="sm" variant={s.status === 'reviewed' ? 'primary' : 'secondary'} onClick={() => handleStatus(s.id, 'reviewed')}>Mark Reviewed</Button>
                <Button size="sm" variant={s.status === 'closed' ? 'primary' : 'secondary'} onClick={() => handleStatus(s.id, 'closed')}>Close</Button>
                {s.status !== 'new' && (
                  <Button size="sm" variant="secondary" onClick={() => handleStatus(s.id, 'new')}>Reopen</Button>
                )}
                <span className="text-[11px] text-[#737B91] self-center">Status: {s.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
