import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { NotificationCategory, NotificationItem } from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';

const CATEGORIES: Array<{ value: NotificationCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'assessment', label: 'Assessments' },
  { value: 'verification', label: 'Verification' },
  { value: 'project', label: 'Projects' },
  { value: 'task', label: 'Tasks' },
  { value: 'time_earnings', label: 'Time & Earnings' },
  { value: 'payment', label: 'Payments' },
  { value: 'security', label: 'Security' },
];

export function NotificationsPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [category, setCategory] = useState<NotificationCategory | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await adapter.notifications.listNotifications();
        if (cancelled) return;
        setItems(res.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load notifications.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  const filtered = useMemo(() => {
    if (category === 'all') return items;
    return items.filter((n) => n.category === category);
  }, [items, category]);

  async function handleMarkRead(id: string) {
    setSelectedId(id);
    const res = await adapter.notifications.markAsRead(id);
    if (res.data) setItems(res.data);
  }

  async function handleMarkAllRead() {
    const res = await adapter.notifications.markAllAsRead();
    if (res.data) setItems(res.data);
  }

  const selected = items.find((n) => n.id === selectedId) || null;

  return (
    <ContributorShell
      title="Notifications"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Notifications' },
      ]}
      actions={
        <>
          <LinkButton to="/contributor/settings/notifications" variant="secondary" size="sm">
            Notification Preferences
          </LinkButton>
          {items.some((n) => !n.read) && (
            <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
              <CheckCheck className="w-4 h-4" />
              Mark All Read
            </Button>
          )}
        </>
      }
    >
      {loading ? (
        <LoadingState label="Loading notifications..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCategory(c.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                  category === c.value
                    ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                    : 'bg-white text-[#737B91] border-[#ECECF5]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-10 text-center space-y-2">
              <Bell className="w-8 h-8 text-[#7143EC] mx-auto" />
              <h2 className="font-display text-lg font-bold text-[#192448]">
                No notifications right now
              </h2>
              <p className="text-sm text-[#737B91]">
                Updates about assessments, verification, project allocations, and payments appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-3">
                {filtered.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className={`w-full text-left rounded-2xl border p-5 space-y-2 transition-colors ${
                      selectedId === n.id
                        ? 'bg-[#F0EBFF]/40 border-[#7143EC]/40'
                        : 'bg-white border-[#ECECF5] hover:border-[#3B63F5]/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusTag label={n.category.replace(/_/g, ' ')} tone="lavender" />
                      <span className="text-xs text-[#737B91]">
                        {formatInternationalDate(n.createdAt)}
                        {!n.read && ' · Unread'}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#192448]">{n.title}</div>
                    <div className="text-xs text-[#737B91]">{n.summary}</div>
                  </button>
                ))}
              </div>

              <aside className="rounded-2xl bg-white border border-[#ECECF5] p-6 h-fit space-y-3">
                <h3 className="font-display text-base font-bold text-[#192448]">
                  {selected ? selected.title : 'Select a notification'}
                </h3>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  {selected
                    ? selected.detail
                    : 'Choose an item from the list to inspect full details and related workspace actions.'}
                </p>
                {selected?.actionHref && (
                  <Link
                    to={selected.actionHref}
                    className="inline-block text-xs font-semibold text-[#3B63F5] hover:underline"
                  >
                    Open related page
                  </Link>
                )}
              </aside>
            </div>
          )}
        </div>
      )}
    </ContributorShell>
  );
}
