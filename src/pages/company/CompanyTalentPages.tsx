import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ExternalLink,
  Mail,
  Search,
  Send,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { CompanyShell } from '../../components/company/CompanyShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { EmptyState, ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  CompanyContributorProfile,
  CompanyInvitationRecord,
  CompanyProject,
  ContributorMatchCandidate,
} from '../../types/platformExtended';
import { formatInternationalDate } from '../../utils/formatters';
import { countryFilterLabel } from '../../data/contributorConstants';

const AVAILABILITY_LABELS: Record<string, string> = {
  available_now: 'Available now',
  limited_availability: 'Limited availability',
  unavailable: 'Unavailable',
};

interface TalentFilterOptions {
  skills: string[];
  domains: string[];
  availabilities: string[];
  countries: string[];
}

const EMPTY_OPTIONS: TalentFilterOptions = {
  skills: [],
  domains: [],
  availabilities: [],
  countries: [],
};

function invitationTone(status: CompanyInvitationRecord['status']): StatusTone {
  switch (status) {
    case 'accepted':
      return 'success';
    case 'declined':
      return 'danger';
    case 'withdrawn':
      return 'neutral';
    default:
      return 'lavender';
  }
}

function invitationLabel(status: CompanyInvitationRecord['status']): string {
  if (status === 'sent') return 'Pending';
  if (status === 'withdrawn') return 'Cancelled';
  return status;
}

export function CompanyTalentDiscoveryPage({ savedOnly = false }: { savedOnly?: boolean }) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [page, setPage] = useState(1);
  const [projects, setProjects] = useState<CompanyProject[]>([]);
  const [candidates, setCandidates] = useState<ContributorMatchCandidate[]>([]);
  const [filterOptions, setFilterOptions] = useState<TalentFilterOptions>(EMPTY_OPTIONS);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [compareUids, setCompareUids] = useState<string[]>([]);
  const [inviteTarget, setInviteTarget] = useState<ContributorMatchCandidate | null>(null);
  const [inviteProjectId, setInviteProjectId] = useState('');
  const [inviteMessage, setInviteMessage] = useState(
    'We reviewed your OppSift specialist portfolio and would like to invite you to apply for this evaluation project.',
  );
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const requestSeq = useRef(0);

  const loadProjects = useCallback(async () => {
    const projRes = await platformApiFetch<{ projects: CompanyProject[] }>(
      '/api/v1/companies/projects',
      { token: sessionToken },
    );
    if (projRes.ok && projRes.data) {
      setProjects(projRes.data.projects);
    }
  }, [sessionToken]);

  const loadCandidates = useCallback(
    async (targetPage: number) => {
      const seq = ++requestSeq.current;
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (skillFilter) params.set('skill', skillFilter);
      if (domainFilter) params.set('domain', domainFilter);
      if (availabilityFilter) params.set('availability', availabilityFilter);
      if (countryFilter) params.set('country', countryFilter);
      if (selectedProjectId) params.set('projectId', selectedProjectId);
      params.set('page', String(targetPage));
      params.set('pageSize', '6');

      const res = await platformApiFetch<{
        candidates: ContributorMatchCandidate[];
        total: number;
        page: number;
        totalPages: number;
        filterOptions: TalentFilterOptions;
      }>(`/api/v1/companies/talent?${params.toString()}`, { token: sessionToken });

      // Ignore stale responses so the latest query always wins.
      if (seq !== requestSeq.current) return;
      if (!res.ok || !res.data) {
        setError(res.error?.message || 'Unable to load contributor matches.');
        setCandidates([]);
        setTotal(0);
        setTotalPages(0);
        setLoading(false);
        return;
      }
      setCandidates(res.data.candidates || []);
      setFilterOptions(res.data.filterOptions || EMPTY_OPTIONS);
      setTotal(res.data.total || 0);
      setTotalPages(res.data.totalPages || 0);
      setLoading(false);
    },
    [
      sessionToken,
      query,
      skillFilter,
      domainFilter,
      availabilityFilter,
      countryFilter,
      selectedProjectId,
    ],
  );

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCandidates(page);
    }, 250);
    return () => clearTimeout(timer);
  }, [loadCandidates, page]);

  function resetFilters() {
    setQuery('');
    setSkillFilter('');
    setDomainFilter('');
    setAvailabilityFilter('');
    setCountryFilter('');
    setSelectedProjectId('');
    setPage(1);
  }

  function openInvite(candidate: ContributorMatchCandidate) {
    setInviteTarget(candidate);
    setInviteProjectId(selectedProjectId || projects[0]?.id || '');
    setInviteError(null);
  }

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
    } else {
      pushToast({
        tone: 'error',
        title: 'Unable to update shortlist',
        description: res.error?.message,
      });
    }
  }

  async function handleSendInvite() {
    if (!inviteTarget) return;
    setInviteError(null);
    if (!inviteProjectId) {
      setInviteError('Select a project before sending an invitation. Create a project first if none exist.');
      return;
    }
    if (inviteMessage.trim().length < 10) {
      setInviteError('Invitation message must be at least 10 characters.');
      return;
    }
    setInviting(true);
    const res = await platformApiFetch('/api/v1/companies/invitations', {
      method: 'POST',
      token: sessionToken,
      body: {
        projectId: inviteProjectId,
        contributorUid: inviteTarget.uid,
        message: inviteMessage.trim(),
      },
    });
    setInviting(false);
    if (res.ok) {
      pushToast({
        tone: 'success',
        title: 'Invitation created',
        description:
          'Saved to the company and contributor workspaces. External email delivery is not configured.',
      });
      setInviteTarget(null);
      await loadCandidates(page);
    } else {
      setInviteError(res.error?.message || 'Unable to send invitation.');
    }
  }

  const displayed = savedOnly ? candidates.filter((c) => c.shortlisted) : candidates;
  const compared = candidates.filter((c) => compareUids.includes(c.uid));
  const activeFilterCount =
    (query.trim() ? 1 : 0) +
    (skillFilter ? 1 : 0) +
    (domainFilter ? 1 : 0) +
    (availabilityFilter ? 1 : 0) +
    (countryFilter ? 1 : 0) +
    (selectedProjectId ? 1 : 0);

  return (
    <CompanyShell
      title={savedOnly ? 'Saved Talent Shortlist' : 'Talent Discovery'}
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: savedOnly ? 'Saved Talent' : 'Talent Discovery' },
      ]}
      subtitle="Search contributor portfolios with transparent matching criteria. OppSift displays explicit skill, language, domain, and availability alignment instead of opaque AI match scores."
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
      <section className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#737B91] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search contributors"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, skill, language, domain, or country..."
              className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] pl-10 pr-3.5 py-2 text-sm text-[#192448]"
            />
          </div>
          <select
            aria-label="Match project criteria"
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setPage(1);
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
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter by skill"
            value={skillFilter}
            onChange={(e) => {
              setSkillFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
          >
            <option value="">All skills</option>
            {filterOptions.skills.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by domain"
            value={domainFilter}
            onChange={(e) => {
              setDomainFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
          >
            <option value="">All domains</option>
            {filterOptions.domains.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by availability"
            value={availabilityFilter}
            onChange={(e) => {
              setAvailabilityFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
          >
            <option value="">Any availability</option>
            {filterOptions.availabilities.map((a) => (
              <option key={a} value={a}>
                {AVAILABILITY_LABELS[a] || a}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by country"
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs text-[#192448]"
          >
            <option value="">All countries</option>
            {filterOptions.countries.map((c) => (
              <option key={c} value={c}>
                {countryFilterLabel(c)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#737B91]">
          <span>
            {loading
              ? 'Matching contributor portfolios...'
              : `${savedOnly ? displayed.length : total} contributor${(savedOnly ? displayed.length : total) === 1 ? '' : 's'} found${activeFilterCount > 0 ? ` with ${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}` : ''}`}
          </span>
          <Button variant="secondary" size="sm" onClick={resetFilters}>
            Reset Filters
          </Button>
        </div>
      </section>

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
      ) : error ? (
        <ErrorState message={error} />
      ) : displayed.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title={savedOnly ? 'No shortlisted talent yet' : 'No matching contributors found'}
          description={
            savedOnly
              ? 'Save contributors from Talent Discovery to build a shortlist.'
              : 'Try broadening your search or clearing filters, or publish your project to the qualified contributor pool.'
          }
          action={
            !savedOnly ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Reset Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {displayed.map((c) => (
            <article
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
                    {c.country} · Availability:{' '}
                    {AVAILABILITY_LABELS[c.availabilityStatus || ''] || 'Not specified'} · Languages:{' '}
                    {c.languages.join(', ') || 'Not listed'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <Link
                    to={`/company/talent/${c.uid}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#3B63F5]/30 bg-[#F0EBFF] text-xs font-semibold text-[#3B63F5]"
                  >
                    View Profile
                  </Link>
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
                        prev.includes(c.uid)
                          ? prev.filter((x) => x !== c.uid)
                          : [...prev, c.uid].slice(-3),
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
                    onClick={() => openInvite(c)}
                  >
                    <Send className="w-3.5 h-3.5" />
                    Invite to Project
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(c.domains || []).map((d) => (
                  <StatusTag key={d} label={d} tone="info" />
                ))}
                {(c.skills || []).slice(0, 8).map((s) => (
                  <StatusTag key={s} label={s} tone="neutral" />
                ))}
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
            </article>
          ))}

          {!savedOnly && totalPages > 1 && (
            <div className="flex items-center justify-between rounded-2xl bg-white border border-[#ECECF5] p-4 text-xs text-[#4C5570]">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous
              </Button>
              <span>
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}
        </div>
      )}

      {inviteTarget && (
        <div className="fixed inset-0 z-50 bg-[#192448]/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-label={`Invite ${inviteTarget.displayName}`}
            className="w-full max-w-lg rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-[#192448]">
              Invite {inviteTarget.displayName}
            </h3>
            <p className="text-xs text-[#737B91]">
              Invitations are saved in the workspace for the contributor. External email delivery is not
              configured. Invitations do not assign tasks or unlock project access.
            </p>
            {inviteError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700"
              >
                {inviteError}
              </div>
            )}
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#192448]">Target Project</span>
              <select
                value={inviteProjectId}
                onChange={(e) => setInviteProjectId(e.target.value)}
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
              >
                <option value="">Select a project</option>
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
              <Button variant="primary" size="sm" loading={inviting} onClick={handleSendInvite}>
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
  const [profile, setProfile] = useState<CompanyContributorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      setNotFound(false);
      const res = await platformApiFetch<{ profile: CompanyContributorProfile }>(
        `/api/v1/companies/talent/${encodeURIComponent(contributorId)}`,
        { token: sessionToken },
      );
      if (cancelled) return;
      if (res.ok && res.data?.profile) {
        setProfile(res.data.profile);
      } else if (res.error?.code === 'not_found' || res.error?.code === 'http_404') {
        setProfile(null);
        setNotFound(true);
      } else {
        setProfile(null);
        setError(res.error?.message || 'Unable to load contributor profile.');
      }
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, contributorId]);

  return (
    <CompanyShell
      title={profile?.fullName || 'Contributor Profile'}
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Talent', href: '/company/talent' },
        { label: profile?.fullName || contributorId },
      ]}
      actions={
        <Link
          to="/company/talent"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#ECECF5] bg-white text-xs font-semibold text-[#192448]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Talent Discovery
        </Link>
      }
    >
      {loading ? (
        <LoadingState label="Loading contributor profile..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : notFound || !profile ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="Contributor unavailable"
          description="This contributor profile does not exist or is not visible to companies."
        />
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-[#192448]">{profile.fullName}</h2>
              {profile.isPreviewRecord && <StatusTag label="Preview Profile" tone="lavender" />}
              <StatusTag
                label={AVAILABILITY_LABELS[profile.availabilityStatus] || profile.availabilityStatus}
                tone={profile.availabilityStatus === 'available_now' ? 'success' : 'info'}
              />
            </div>
            <p className="text-sm text-[#4C5570]">{profile.headline}</p>
            <p className="text-xs text-[#737B91]">
              {profile.country} · {profile.timezone} · Languages: {profile.languagesSummary || 'Not listed'}
            </p>
            {profile.executiveBio && (
              <p className="text-sm text-[#4C5570] leading-relaxed">{profile.executiveBio}</p>
            )}
            <Link
              to={`/talent/${profile.portfolioSlug}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3B63F5] hover:underline"
            >
              Inspect Full Public Portfolio
              <ExternalLink className="w-4 h-4" />
            </Link>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#192448]">Skills & Expertise</h3>
              <div className="flex flex-wrap gap-1.5">
                {profile.domainTags.map((d) => (
                  <StatusTag key={d} label={d} tone="info" />
                ))}
              </div>
              {profile.skills.length === 0 ? (
                <p className="text-xs text-[#737B91]">No skills listed yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {profile.skills.map((s) => (
                    <li key={s.skillName} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                      <span className="font-semibold text-[#192448]">{s.skillName}</span>
                      <span className="text-[#737B91]">
                        {s.category} · {s.proficiencyLevel} · {s.evidenceLabel || s.source.replace(/_/g, ' ')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {profile.toolsAndTechnologies.length > 0 && (
                <p className="text-xs text-[#4C5570]">
                  <span className="font-semibold text-[#192448]">Tools: </span>
                  {profile.toolsAndTechnologies.join(', ')}
                </p>
              )}
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Verification & Engagement
              </h3>
              {profile.verifiedBadges.length === 0 ? (
                <p className="text-xs text-[#737B91]">No public verification badges disclosed.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {profile.verifiedBadges.map((b, idx) => (
                    <li key={`${b.label}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                      <span className="text-[#192448]">{b.label}</span>
                      <StatusTag
                        label={b.status}
                        tone={b.status === 'verified' ? 'success' : 'neutral'}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <div className="text-xs text-[#4C5570] space-y-1 pt-2 border-t border-[#ECECF5]">
                <div>
                  <span className="font-semibold text-[#192448]">Preferred engagement: </span>
                  {profile.preferredEngagementModels.join(', ') || 'Not specified'}
                </div>
                <div>
                  <span className="font-semibold text-[#192448]">Weekly capacity: </span>
                  {profile.weeklyCapacity || 'Not specified'}
                </div>
              </div>
            </section>
          </div>

          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#192448]">Relevant Experience</h3>
            {profile.experienceTimeline.length === 0 ? (
              <p className="text-xs text-[#737B91]">No experience entries listed yet.</p>
            ) : (
              <div className="space-y-3">
                {profile.experienceTimeline.map((e) => (
                  <div key={e.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs">
                    <div className="font-semibold text-[#192448]">
                      {e.role} · {e.organization}
                    </div>
                    <div className="text-[#737B91]">{e.period}</div>
                    <p className="text-[#4C5570] mt-1">{e.impactSummary}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#192448]">Portfolio Case Studies</h3>
              {profile.caseStudies.length === 0 ? (
                <p className="text-xs text-[#737B91]">No public case studies yet.</p>
              ) : (
                <div className="space-y-3">
                  {profile.caseStudies.map((c) => (
                    <div key={c.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs space-y-1">
                      <div className="font-semibold text-[#192448]">{c.title}</div>
                      <div className="text-[#737B91]">
                        {c.domain} · {c.rolePlayed}
                      </div>
                      <p className="text-[#4C5570]">{c.deliverableSummary}</p>
                      {c.measurableOutcome && <p className="text-[#4C5570]">{c.measurableOutcome}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#192448]">Work Samples</h3>
              {profile.workSamples.length === 0 ? (
                <p className="text-xs text-[#737B91]">No public work samples yet.</p>
              ) : (
                <div className="space-y-3">
                  {profile.workSamples.map((w) => (
                    <div key={w.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs space-y-1">
                      <div className="font-semibold text-[#192448]">{w.title}</div>
                      <div className="text-[#737B91]">{w.sampleType.replace(/_/g, ' ')}</div>
                      <p className="text-[#4C5570]">{w.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </CompanyShell>
  );
}

export function CompanyInvitationsPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<CompanyInvitationRecord[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await platformApiFetch<{ invitations: CompanyInvitationRecord[] }>(
      '/api/v1/companies/invitations',
      { token: sessionToken },
    );
    if (res.ok && res.data) {
      setInvitations(res.data.invitations || []);
    } else {
      setError(res.error?.message || 'Unable to load sent invitations.');
      setInvitations([]);
    }
    setLoading(false);
  }, [sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleResend(invitationId: string) {
    setBusyId(invitationId);
    const res = await platformApiFetch<{ invitation: CompanyInvitationRecord; notice?: string }>(
      `/api/v1/companies/invitations/${invitationId}/resend`,
      { method: 'POST', token: sessionToken },
    );
    setBusyId(null);
    if (res.ok) {
      pushToast({
        tone: 'info',
        title: 'Invitation refreshed',
        description:
          res.data?.notice ||
          'External email delivery is not configured. The invitation stays in the contributor workspace.',
      });
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Unable to resend invitation', description: res.error?.message });
    }
  }

  async function handleCancel(invitationId: string) {
    setBusyId(invitationId);
    const res = await platformApiFetch<{ invitation: CompanyInvitationRecord }>(
      `/api/v1/companies/invitations/${invitationId}/cancel`,
      { method: 'POST', token: sessionToken },
    );
    setBusyId(null);
    setConfirmCancelId(null);
    if (res.ok) {
      pushToast({ tone: 'success', title: 'Invitation cancelled' });
      await load();
    } else {
      pushToast({ tone: 'error', title: 'Unable to cancel invitation', description: res.error?.message });
    }
  }

  return (
    <CompanyShell
      title="Talent Invitations"
      breadcrumbs={[
        { label: 'Company', href: '/company/dashboard' },
        { label: 'Invitations' },
      ]}
      actions={
        <Link
          to="/company/talent"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white oppsift-primary-gradient"
        >
          <Send className="w-3.5 h-3.5" />
          Invite from Talent Discovery
        </Link>
      }
    >
      <div className="rounded-2xl bg-[#F0EBFF]/60 border border-[#7143EC]/25 p-4 text-xs text-[#4C5570] flex items-start gap-2.5">
        <Mail className="w-4 h-4 text-[#7143EC] shrink-0 mt-0.5" />
        <span>
          External email delivery is not configured in this environment. Invitations are saved in the
          workspace for the contributor and are not sent by email. Accepting an invitation does not
          assign tasks.
        </span>
      </div>

      {loading ? (
        <LoadingState label="Loading sent invitations..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : invitations.length === 0 ? (
        <EmptyState
          icon={<Mail className="w-6 h-6" />}
          title="No invitations sent yet"
          description="Discover qualified contributors in Talent Discovery and send direct invitations to specific projects."
          action={
            <Link
              to="/company/talent"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white oppsift-primary-gradient"
            >
              Open Talent Discovery
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {invitations.map((inv) => (
            <article
              key={inv.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-[#192448]">
                    {inv.contributorName} → {inv.projectTitle}
                  </div>
                  <p className="text-xs text-[#737B91] mt-1">
                    Sent {formatInternationalDate(inv.sentAt)}
                  </p>
                </div>
                <StatusTag label={invitationLabel(inv.status)} tone={invitationTone(inv.status)} />
              </div>
              <p className="text-xs text-[#4C5570] rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3">
                {inv.message}
              </p>
              {inv.status === 'sent' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busyId === inv.id}
                    onClick={() => void handleResend(inv.id)}
                  >
                    Resend in Workspace
                  </Button>
                  {confirmCancelId === inv.id ? (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={busyId === inv.id}
                        onClick={() => void handleCancel(inv.id)}
                      >
                        Confirm Cancel
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmCancelId(null)}
                      >
                        Keep Invitation
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirmCancelId(inv.id)}
                    >
                      Cancel Invitation
                    </Button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </CompanyShell>
  );
}
