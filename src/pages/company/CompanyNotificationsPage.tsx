import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  CompanyNotificationItem,
  CompanyUserPreferences,
} from '../../types/platformExtended';

interface NotificationListResponse {
  notifications: CompanyNotificationItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  unreadCount: number;
  suppressedByPreference: boolean;
  delivery: {
    inApp: boolean;
    emailConfigured: boolean;
    notice: string;
  };
}

export function CompanyNotificationsPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [items, setItems] = useState<CompanyNotificationItem[]>([]);
  const [meta, setMeta] = useState<NotificationListResponse | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const [dateFormat, setDateFormat] = useState<'locale' | 'iso'>('locale');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadPrefs() {
      const res = await platformApiFetch<{ preferences: CompanyUserPreferences }>(
        '/api/v1/companies/preferences',
        { token: sessionToken },
      );
      if (!cancelled && res.ok && res.data?.preferences) {
        setDateFormat(res.data.preferences.dateFormat === 'iso' ? 'iso' : 'locale');
      }
    }
    void loadPrefs();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      params.set('filter', filter);
      params.set('page', String(page));
      params.set('pageSize', '10');
      const res = await platformApiFetch<NotificationListResponse>(
        `/api/v1/companies/notifications?${params.toString()}`,
        { token: sessionToken },
      );
      if (cancelled) return;
      if (!res.ok || !res.data) {
        setError(res.error?.message || 'Unable to load notifications.');
      } else {
        setItems(res.data.notifications || []);
        setMeta(res.data);
      }
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, filter, page, reloadKey]);

  function formatTimestamp(value: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return dateFormat === 'iso' ? date.toISOString() : date.toLocaleString();
  }

  async function handleMarkRead(id: string) {
    setBusyId(id);
    const res = await platformApiFetch<{ notification: CompanyNotificationItem; unreadCount: number }>(
      `/api/v1/companies/notifications/${id}/read`,
      { method: 'POST', token: sessionToken },
    );
    setBusyId(null);
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'Unable to mark notification read', description: res.error?.message });
      return;
    }
    setReloadKey((k) => k + 1);
  }

  async function handleMarkAllRead() {
    const res = await platformApiFetch<{ updated: number; unreadCount: number }>(
      '/api/v1/companies/notifications/read-all',
      { method: 'POST', token: sessionToken },
    );
    if (res.ok) {
      pushToast({ tone: 'success', title: 'All notifications marked read' });
      setReloadKey((k) => k + 1);
    } else {
      pushToast({ tone: 'error', title: 'Unable to mark all read', description: res.error?.message });
    }
  }

  async function openNotification(item: CompanyNotificationItem) {
    if (!item.read) {
      await platformApiFetch(`/api/v1/companies/notifications/${item.id}/read`, {
        method: 'POST',
        token: sessionToken,
      });
    }
    navigate(item.href || '/company/dashboard');
  }

  const unreadCount = meta?.unreadCount ?? items.filter((n) => !n.read).length;

  return (
    <CompanyShell
      title="Company Notifications"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Notifications' },
      ]}
      subtitle="In-app notifications about invitations, submissions, review decisions, support replies, project changes and team events."
      actions={
        <>
          <Link
            to="/company/preferences"
            className="inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#ECECF5] bg-white text-[#192448] hover:bg-[#F8F8FF]"
          >
            Notification Preferences
          </Link>
          {unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
              <CheckCheck className="w-4 h-4" />
              Mark All Read
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570]">
          {meta?.delivery.notice ||
            'In-app notifications are stored in OppSift. External email delivery is not configured, so no email is sent.'}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setFilter('all');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                filter === 'all'
                  ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                  : 'bg-white text-[#737B91] border-[#ECECF5]'
              }`}
            >
              All notifications
            </button>
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setFilter('unread');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                filter === 'unread'
                  ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                  : 'bg-white text-[#737B91] border-[#ECECF5]'
              }`}
            >
              Unread only
            </button>
          </div>
          <div className="text-xs text-[#737B91]">
            Unread: <span className="font-semibold text-[#192448]">{unreadCount}</span>
            {meta ? ` · Total: ${meta.total}` : ''}
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading notifications..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : meta?.suppressedByPreference ? (
          <EmptyState
            icon={<Bell className="w-6 h-6" />}
            title="In-app notifications are turned off"
            description="Your personal preferences have in-app notifications disabled. Turn them on in Company Preferences to see notifications here."
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-6 h-6" />}
            title="No company notifications"
            description={
              filter === 'unread'
                ? 'You have no unread notifications. Switch to All notifications to see history.'
                : 'Updates about contributor invitations, submissions, QA reviews, support replies and team events appear here.'
            }
          />
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl border p-5 space-y-2 ${
                  n.read ? 'bg-white border-[#ECECF5]' : 'bg-[#F0EBFF]/40 border-[#7143EC]/30'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusTag label={n.category} tone="lavender" />
                    {!n.read && (
                      <span className="text-[11px] font-semibold text-[#7143EC]">Unread</span>
                    )}
                  </div>
                  <span className="text-xs text-[#737B91]">{formatTimestamp(n.createdAt)}</span>
                </div>
                <div className="text-sm font-bold text-[#192448]">{n.title}</div>
                <p className="text-xs text-[#737B91]">{n.body}</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => openNotification(n)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#3B63F5] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open notification
                  </button>
                  {!n.read && (
                    <button
                      type="button"
                      disabled={busyId === n.id}
                      onClick={() => handleMarkRead(n.id)}
                      className="text-xs font-semibold text-[#7143EC] hover:underline disabled:opacity-50"
                    >
                      Mark as read
                    </button>
                  )}
                  <Link
                    to={n.href || '/company/dashboard'}
                    className="text-xs font-semibold text-[#737B91] hover:underline"
                  >
                    Related record
                  </Link>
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
