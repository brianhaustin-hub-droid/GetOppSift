import React, { useEffect, useState } from 'react';
import { Check, Mail, X } from 'lucide-react';
import { Button } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { useToast } from '../../hooks/useToast';
import { ProjectInvitation } from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';

function toneForInvitation(status: ProjectInvitation['status']): StatusTone {
  switch (status) {
    case 'accepted':
      return 'success';
    case 'declined':
      return 'danger';
    case 'pending':
      return 'lavender';
    default:
      return 'neutral';
  }
}

export function ContributorInvitationsPage() {
  const { adapter } = useContributorSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await adapter.projects.listInvitations();
      if (!res.ok) {
        setError(res.error?.message || 'Unable to load invitations.');
        setInvitations([]);
        return;
      }
      setInvitations(res.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load invitations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter]);

  async function handleRespond(invitationId: string, action: 'accept' | 'decline') {
    setRespondingId(invitationId);
    const res = await adapter.projects.respondInvitation(invitationId, action);
    setRespondingId(null);
    if (!res.ok || !res.data) {
      pushToast({
        tone: 'error',
        title: 'Unable to update invitation',
        description: res.error?.message,
      });
      return;
    }
    setInvitations((prev) =>
      prev.map((inv) => (inv.id === invitationId ? { ...inv, ...res.data! } : inv)),
    );
    pushToast({
      tone: 'success',
      title: action === 'accept' ? 'Invitation accepted' : 'Invitation declined',
      description:
        action === 'accept'
          ? 'Task assignment stays a separate company step.'
          : 'The company can see that you declined.',
    });
  }

  return (
    <ContributorShell
      title="Project Invitations"
      subtitle="Review company invitations to projects. Accepting an invitation does not assign tasks or unlock project access."
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Invitations' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading project invitations..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : invitations.length === 0 ? (
        <EmptyState
          icon={<Mail className="w-6 h-6" />}
          title="No project invitations yet"
          description="When a company invites you to a project from Talent Discovery, the invitation appears here."
        />
      ) : (
        <div className="space-y-4">
          {invitations.map((inv) => {
            const title = inv.projectTitle || `Project ${inv.projectId}`;
            const company = inv.organizationName || 'OppSift Company';
            return (
              <article
                key={inv.id}
                className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-[#192448]">{title}</h2>
                    <p className="text-xs text-[#737B91]">
                      From {company} · Invited {formatInternationalDate(inv.invitedAt)}
                    </p>
                  </div>
                  <StatusTag
                    label={inv.status.replace(/_/g, ' ')}
                    tone={toneForInvitation(inv.status)}
                  />
                </div>
                {inv.message && (
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-sm text-[#4C5570]">
                    {inv.message}
                  </div>
                )}
                {inv.status === 'pending' && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#ECECF5]">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={respondingId === inv.id}
                      onClick={() => void handleRespond(inv.id, 'accept')}
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept Invitation
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={respondingId === inv.id}
                      onClick={() => void handleRespond(inv.id, 'decline')}
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline Invitation
                    </Button>
                  </div>
                )}
                {inv.status !== 'pending' && (
                  <p className="text-xs text-[#737B91]">
                    This invitation is {inv.status === 'expired' ? 'cancelled by the company' : inv.status}.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </ContributorShell>
  );
}
