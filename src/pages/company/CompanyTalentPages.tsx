import React, { useEffect, useState } from 'react';
import { Bookmark, ExternalLink, Mail, Search, Send, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  CompanyInvitationRecord,
  CompanyProject,
  ContributorMatchCandidate,
} from '../../types/platformExtended';

export function CompanyTalentDiscoveryPage({ savedOnly = false }: { savedOnly?: boolean }) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [candidates, setCandidates] = useState<ContributorMatchCandidate[]>([]);
  const [compareUids, setCompareUids] = useState<string[]>([]);
  const [inviteTarget, setInviteTarget] = useState<ContributorMatchCandidate | null>(null);
  const [inviteMessage, setInviteMessage] = useState(
    'We reviewed your OppSift specialist portfolio and would like to invite you to apply for this evaluation project.',
  );

  async function loadData(searchText: string, projId: string) {
    setLoading(true);
    const params = new URLSearchParams();
    if (searchText.trim()) params.set('q', searchText.trim());
    if (projId) params.set('projectId', projId);

    const [projRes, talRes] = await Promise.all([
      platformApiFetch<{ projects: CompanyProject[] }>('/api/v1/companies/projects', {
        token: sessionToken,
      }),
      platformApiFetch<{ candidates: ContributorMatchCandidate[] }>(
        `/api/v1/companies/talent?${params.toString()}`,
        { token: sessionToken },
      ),
    ]);
    setProjects(projRes.data?.projects || []);
    setCandidates(talRes.data?.candidates || []);
    if (!projId && projRes.data?.projects?.[0]) {
      setSelectedProjectId(projRes.data.projects[0].id);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadData('', '');
  }, [sessionToken]);

  async function handleToggleShortlist(uid: string) {
    const res = await platformApiFetch<{ shortlisted: boolean }>(
      `/api/v1/companies/talent/${uid}/shortlist`,
      { method: 'POST', token: sessionToken },
    );
    if (res.ok && res.data) {
      setCandidates((prev) =>
        prev.map((c) => (c.uid === uid ? { ...c, shortlisted: res.data!.shortlisted } : c)),
      );
      pushToast({
        tone: 'info',
        title: res.data.shortlisted ? 'Added to saved talent' : 'Removed from saved talent',
      });
    }
  }

  async function handleSendInvite() {
    if (!inviteTarget || !selectedProjectId) return;
    const res = await platformApiFetch('/api/v1/companies/invitations', {
      method: 'POST',
      token: sessionToken,
      body: {
        projectId: selectedProjectId,
        contributorUid: inviteTarget.uid,
        message: inviteMessage.trim(),
      },
    });
    if (res.ok) {
      pushToast({
        tone: 'success',
        title: 'Invitation sent',
        description: `${inviteTarget.displayName} invited to project.`,
      });
      setInviteTarget(null);
      void loadData(query, selectedProjectId);
    } else {
      pushToast({ tone: 'error', title: 'Invite failed', description: res.error?.message });
    }
  }

  const displayed = savedOnly ? candidates.filter((c) => c.shortlisted) : candidates;
  const compared = candidates.filter((c) => compareUids.includes(c.uid));

  return (
    <CompanyShell
      title={savedOnly ? 'Saved Talent Shortlist' : 'Talent Discovery'}
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: savedOnly ? 'Saved Talent' : 'Talent Discovery' },
      ]}
      subtitle="Search contributor portfolios with transparent matching criteria. OppSift displays explicit skill/language/location alignment instead of opaque AI match scores."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            to="/company/talent/saved"
            className="px-3.5 py-2 rounded-xl border border-[#ECECF5] bg-white text-xs font-semibold text-[#192448]"
          >
            Saved Shortlist
          </Link>
          <Link
            to="/company/invitations"
            className="px-3.5 py-2 rounded-xl border border-[#ECECF5] bg-white text-xs font-semibold text-[#192448]"
          >
            Sent Invitations
          </Link>
        </div>
      }
    >
      <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#737B91] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by skill, language, domain, or country..."
            className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] pl-10 pr-3.5 py-2 text-sm text-[#192448]"
          />
        </div>
        <select
          value={selectedProjectId}
          onChange={(e) => {
            setSelectedProjectId(e.target.value);
            void loadData(query, e.target.value);
          }}
          className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
        >
          <option value="">Match criteria: General</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              Project criteria: {p.title}
            </option>
          ))}
        </select>
        <Button
          variant="primary"
          size="sm"
          onClick={() => void loadData(query, selectedProjectId)}
        >
          Apply Filter
        </Button>
      </div>

      {compared.length > 0 && (
        <section className="rounded-2xl bg-white border border-[#3B63F5]/30 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#192448]">
              Side-by-Side Candidate Comparison ({compared.length})
            </h2>
            <button
              type="button"
              onClick={() => setCompareUids([])}
              className="text-xs text-[#737B91] hover:underline cursor-pointer"
            >
              Clear comparison
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#ECECF5] text-[#737B91]">
                <tr>
                  <th className="py-2 pr-4">Candidate</th>
                  <th className="py-2 pr-4">Location</th>
                  <th className="py-2 pr-4">Languages</th>
                  <th className="py-2 pr-4">Skills</th>
                  <th className="py-2">Alignment Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECF5]">
                {compared.map((c) => (
                  <tr key={c.uid}>
                    <td className="py-2.5 pr-4 font-semibold text-[#192448]">{c.displayName}</td>
                    <td className="py-2.5 pr-4 text-[#4C5570]">{c.country}</td>
                    <td className="py-2.5 pr-4 text-[#4C5570]">{c.languages.join(', ')}</td>
                    <td className="py-2.5 pr-4 text-[#4C5570]">{c.skills.join(', ')}</td>
                    <td className="py-2.5 text-[#4C5570]">{c.matchReasons.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {loading ? (
        <LoadingState label="Matching contributor portfolios..." />
      ) : displayed.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title={savedOnly ? 'No shortlisted talent yet' : 'No matching contributors found'}
          description="Try broadening your skill or country filters, or publish your project to the qualified contributor pool."
        />
      ) : (
        <div className="space-y-4">
          {displayed.map((c) => (
            <div
              key={c.uid}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      {c.displayName}
                    </h3>
                    {c.isPreviewRecord && <StatusTag label="Preview Profile" tone="lavender" />}
                    {c.shortlisted && <StatusTag label="Shortlisted" tone="success" />}
                  </div>
                  <p className="text-sm text-[#4C5570]">{c.headline}</p>
                  <p className="text-xs text-[#737B91]">
                    {c.country} · Languages: {c.languages.join(', ')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <Link
                    to={`/talent/${c.portfolioSlug}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] text-xs font-semibold text-[#192448]"
                  >
                    Public Portfolio
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setCompareUids((prev) =>
                        prev.includes(c.uid) ? prev.filter((x) => x !== c.uid) : [...prev, c.uid].slice(-3),
                      )
                    }
                  >
                    {compareUids.includes(c.uid) ? 'Comparing' : 'Compare'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleToggleShortlist(c.uid)}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    {c.shortlisted ? 'Saved' : 'Save'}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setInviteTarget(c)}
                  >
                    <Send className="w-3.5 h-3.5" />
                    Invite to Project
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#ECECF5]">
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 space-y-1">
                  <span className="font-semibold text-[#192448]">Transparent Alignment Reasons</span>
                  <ul className="text-[#4C5570] space-y-0.5">
                    {c.matchReasons.length === 0 ? (
                      <li>General contributor profile match</li>
                    ) : (
                      c.matchReasons.map((r) => <li key={r}>• {r}</li>)
                    )}
                  </ul>
                </div>
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 space-y-1">
                  <span className="font-semibold text-[#192448]">Missing Criteria / Verification</span>
                  <ul className="text-[#737B91] space-y-0.5">
                    {c.missingCriteria.length === 0 ? (
                      <li>No gaps detected against selected project requirements</li>
                    ) : (
                      c.missingCriteria.map((m) => <li key={m}>• {m}</li>)
                    )}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {inviteTarget && (
        <div className="fixed inset-0 z-50 bg-[#192448]/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Invite {inviteTarget.displayName}
            </h3>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Target Project</span>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Invitation Message</span>
              <textarea
                rows={3}
                value={inviteMessage}
                onChange={(e) => setInviteMessage(e.target.value)}
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm text-[#192448]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setInviteTarget(null)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleSendInvite}>
                Send Invitation
              </Button>
            </div>
          </div>
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyTalentDetailPage() {
  const { contributorId = '' } = useParams();
  const { sessionToken } = usePlatformSession();
  const [candidate, setCandidate] = useState<ContributorMatchCandidate | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ candidates: ContributorMatchCandidate[] }>(
        '/api/v1/companies/talent',
        { token: sessionToken },
      );
      if (!cancelled) {
        setCandidate(
          (res.data?.candidates || []).find((c) => c.uid === contributorId) || null,
        );
        setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, contributorId]);

  return (
    <CompanyShell
      title={candidate?.displayName || 'Contributor Details'}
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Talent', href: '/company/talent' },
        { label: candidate?.displayName || contributorId },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading contributor details..." />
      ) : !candidate ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="Contributor unavailable"
          description="Contributor details are private or unavailable."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#192448]">
            {candidate.displayName}
          </h2>
          <p className="text-sm text-[#4C5570]">{candidate.headline}</p>
          <p className="text-xs text-[#737B91]">
            Skills: {candidate.skills.join(', ')} · Languages: {candidate.languages.join(', ')}
          </p>
          <Link
            to={`/talent/${candidate.portfolioSlug}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3B63F5] hover:underline"
          >
            Inspect Full Public Portfolio
            <ExternalLink className="w-4 h-4" />
          </Link>
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyInvitationsPage() {
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [invitations, setInvitations] = useState<CompanyInvitationRecord[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await platformApiFetch<{ invitations: CompanyInvitationRecord[] }>(
        '/api/v1/companies/talent',
        { token: sessionToken },
      );
      if (!cancelled) {
        setInvitations(res.data?.invitations || []);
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
      title="Talent Invitations"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Invitations' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading sent invitations..." />
      ) : invitations.length === 0 ? (
        <EmptyState
          icon={<Mail className="w-6 h-6" />}
          title="No invitations sent yet"
          description="Discover qualified contributors in Talent Discovery and send direct invitations to specific projects."
        />
      ) : (
        <div className="space-y-3">
          {invitations.map((inv) => (
            <div
              key={inv.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-5 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-bold text-[#192448]">
                  {inv.contributorName} → {inv.projectTitle}
                </div>
                <p className="text-xs text-[#737B91] mt-1">{inv.message}</p>
              </div>
              <StatusTag label={inv.status} tone="info" />
            </div>
          ))}
        </div>
      )}
    </CompanyShell>
  );
}
