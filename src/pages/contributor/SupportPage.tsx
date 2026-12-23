import React, { useEffect, useState } from 'react';
import { HelpCircle, Info, Paperclip, Send } from 'lucide-react';
import { Button } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { SupportTicket, SupportTicketCategory } from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';

const FAQS = [
  {
    q: 'How are assessment results evaluated?',
    a: 'All official assessment scoring and qualification decisions are evaluated server-side. Client browsers do not compute official scores.',
  },
  {
    q: 'Does OppSift track my screen or keyboard in the background?',
    a: 'No. Time tracking is strictly contributor-initiated using Start, Pause, Resume, and End controls.',
  },
  {
    q: 'How are hourly vs. task-based projects paid?',
    a: 'Compensation models are disclosed before task acceptance. Hourly roles pay approved session duration; task-based roles pay per approved deliverable.',
  },
  {
    q: 'How does identity verification work?',
    a: 'Identity verification runs through OppSift\'s own first-party workflow in the Verification Centre. Open Identity Verification to start or resume a case, review your information, and check status. Secure evidence photos are encrypted in private server-side storage where encryption is configured, and you can delete identity data from the Identity Data Centre.',
  },
];

export function SupportPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicketCategory>('general');
  const [description, setDescription] = useState('');
  const [attachmentNames, setAttachmentNames] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await adapter.support.listTickets();
        if (cancelled) return;
        setTickets(res.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load support records.');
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (!subject.trim() || !description.trim()) {
      setNotice('Provide both a subject and description.');
      return;
    }
    setSubmitting(true);
    const res = await adapter.support.createTicket({
      subject: subject.trim(),
      category,
      description: description.trim(),
      attachmentNames,
    });
    setSubmitting(false);
    if (!res.ok) {
      setNotice(
        res.error?.message || 'Support ticket delivery requires an active backend connection.',
      );
      return;
    }
    if (res.data) {
      setTickets((prev) => [res.data!, ...prev]);
      setSubject('');
      setDescription('');
      setAttachmentNames([]);
      setNotice(
        `Ticket ${res.data.referenceNumber} recorded in local preview memory (no live support backend connected).`,
      );
    }
  }

  return (
    <ContributorShell
      title="Contributor Support"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Support' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading help centre..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl bg-[#F0EBFF]/60 border border-[#7143EC]/25 p-4 flex items-start gap-2.5 text-xs text-[#192448]">
            <Info className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
            <span>
              In preview or offline environments without a live support backend, support requests remain in local preview state rather than claiming delivery to support staff.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4.5 h-4.5 text-[#3B63F5]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Frequently Asked Questions
                </h2>
              </div>
              <div className="space-y-3">
                {FAQS.map((item) => (
                  <div
                    key={item.q}
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1"
                  >
                    <div className="text-sm font-semibold text-[#192448]">{item.q}</div>
                    <p className="text-xs text-[#737B91] leading-relaxed">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>

            <form
              onSubmit={handleSubmit}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-[#192448]">
                Prepare Support Request
              </h2>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
                >
                  <option value="general">General Support</option>
                  <option value="assessment">Assessments</option>
                  <option value="verification">Verification</option>
                  <option value="project">Projects</option>
                  <option value="task">Task Workspace</option>
                  <option value="compensation">Time, Earnings & Payouts</option>
                  <option value="account">Account & Security</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Subject</span>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your question..."
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm text-[#192448]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#192448]">Description</span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Include project title, task reference, or relevant detail..."
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm text-[#192448]"
                />
              </label>

              <label className="block space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#192448]">
                  <Paperclip className="w-3.5 h-3.5" />
                  Select Attachments (Local Filename Metadata Only)
                </span>
                <input
                  type="file"
                  multiple
                  onChange={(e) => {
                    const names = Array.from(e.target.files || []).map((f) => f.name);
                    setAttachmentNames(names);
                  }}
                  className="block w-full text-xs text-[#737B91]"
                />
              </label>

              {notice && (
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-xs text-[#192448]">
                  {notice}
                </div>
              )}

              <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting...' : 'Submit Support Request'}
              </Button>
            </form>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Support Requests
            </h3>
            {tickets.length === 0 ? (
              <p className="text-sm text-[#737B91]">No support requests created yet.</p>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono-data text-[#737B91]">
                          {t.referenceNumber} · {t.category}
                        </span>
                        <div className="text-sm font-bold text-[#192448]">{t.subject}</div>
                      </div>
                      <StatusTag label={t.status.replace(/_/g, ' ')} tone="lavender" />
                    </div>
                    <p className="text-xs text-[#4C5570]">{t.description}</p>
                    <div className="text-[11px] text-[#737B91]">
                      Created {formatInternationalDate(t.createdAt)}
                      {t.responses[0] ? ` · ${t.responses[0].body}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
