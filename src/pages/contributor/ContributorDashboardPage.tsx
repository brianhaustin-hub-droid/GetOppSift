import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Briefcase,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  FileCheck2,
  FolderKanban,
  HelpCircle,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  AssessmentDefinition,
  AssessmentResult,
  ContributorProfile,
  ContributorVerification,
  EarningsSummary,
  LinkedInVerification,
  NotificationItem,
  Project,
  TaskSubmission,
  TimeSession,
} from '../../types/contributorPlatform';
import { Opportunity } from '../../types/opportunity';

export function ContributorDashboardPage() {
  const { adapter, computeOnboardingProgress } = useContributorSession();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ContributorProfile | null>(null);
  const [identity, setIdentity] = useState<ContributorVerification | null>(null);
  const [linkedin, setLinkedin] = useState<LinkedInVerification | null>(null);
  const [assessments, setAssessments] = useState<AssessmentDefinition[]>([]);
  const [results, setResults] = useState<AssessmentResult[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [sessions, setSessions] = useState<TimeSession[]>([]);
  const [earnings, setEarnings] = useState<EarningsSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function loadDashboard() {
      setLoading(true);
      setError(null);
      try {
        const [
          profRes,
          idRes,
          liRes,
          assRes,
          resRes,
          oppRes,
          projRes,
          subRes,
          timeRes,
          earnRes,
          notifRes,
        ] = await Promise.all([
          adapter.profile.getProfile(),
          adapter.verification.getIdentityVerification(),
          adapter.verification.getLinkedInVerification(),
          adapter.assessments.listAssessments(),
          adapter.assessments.listResults(),
          adapter.opportunities.searchContributorOpportunities({
            search: '',
            category: '',
            expertise: '',
            remoteOnly: false,
            country: '',
            compensationModel: '',
            experienceLevel: '',
            minPay: '',
            maxPay: '',
            page: 1,
            pageSize: 3,
          }),
          adapter.projects.listProjects(),
          adapter.submissions.listSubmissions(),
          adapter.timeTracking.listSessions(),
          adapter.earnings.getSummary(),
          adapter.notifications.listNotifications(),
        ]);

        if (cancelled) return;
        setProfile(profRes.data || null);
        setIdentity(idRes.data || null);
        setLinkedin(liRes.data || null);
        setAssessments(assRes.data || []);
        setResults(resRes.data || []);
        setOpportunities(oppRes.items || []);
        setProjects(projRes.data || []);
        setSubmissions(subRes.data || []);
        setSessions(timeRes.data || []);
        setEarnings(earnRes.data || null);
        setNotifications(notifRes.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Unable to load dashboard data.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [adapter]);

  const progress = computeOnboardingProgress({
    profile,
    identity,
    linkedin,
    results,
    projects,
  });

  const totalApprovedSeconds = sessions.reduce(
    (sum, s) => sum + (s.approvedSeconds || 0),
    0,
  );
  const totalRecordedSeconds = sessions.reduce(
    (sum, s) => sum + s.activeSeconds,
    0,
  );

  const formatDuration = (secs: number) => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    return `${hrs}h ${mins}m`;
  };

  return (
    <ContributorShell
      title="Overview"
      breadcrumbs={[{ label: 'Contributor' }, { label: 'Overview' }]}
      actions={
        <>
          <LinkButton to="/contributor/onboarding" variant="secondary" size="sm">
            Continue Onboarding
          </LinkButton>
          <LinkButton to="/contributor/assessments" variant="primary" size="sm">
            Assessment Centre
          </LinkButton>
        </>
      }
    >
      {loading ? (
        <LoadingState label="Loading contributor workspace..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          {/* Welcome Banner */}
          <section className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(25,36,72,0.08)]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#192448]">
                  Welcome back{profile?.displayName ? `, ${profile.displayName}` : ''}
                </h2>
                <p className="text-[15px] text-[#737B91] leading-relaxed">
                  Your workspace for developing skills, qualifying for projects and
                  contributing to better AI.
                </p>
              </div>

              {profile && (
                <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] px-5 py-4 min-w-[220px]">
                  <div className="flex items-center justify-between gap-4 mb-2">
                    <span className="text-xs font-medium text-[#737B91]">
                      Readiness Progress
                    </span>
                    <span className="font-mono-data text-sm font-bold text-[#3B63F5]">
                      {progress.overallPercent}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#ECECF5] overflow-hidden">
                    <div
                      className="h-full oppsift-primary-gradient transition-all duration-300"
                      style={{ width: `${progress.overallPercent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* A. Getting Started & Onboarding Progress */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="font-display text-lg font-bold text-[#192448]">
                  Getting Started
                </h3>
                <p className="text-xs text-[#737B91]">
                  Progress reflects your current profile, verification, and assessment records.
                </p>
              </div>
              <Link
                to="/contributor/onboarding"
                className="text-sm font-semibold text-[#3B63F5] hover:underline whitespace-nowrap"
              >
                Open Guided Onboarding
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {progress.categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={cat.href}
                  className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4 flex items-start gap-3 transition-colors"
                >
                  {cat.completed ? (
                    <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4.5 h-4.5 text-[#737B91] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#192448]">
                      {cat.label}
                    </div>
                    <div className="text-xs text-[#737B91] mt-0.5">{cat.detail}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* B & C: Assessments + Recommended Opportunities */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="w-4.5 h-4.5 text-[#3B63F5]" />
                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      Your Assessments
                    </h3>
                  </div>
                  <Link
                    to="/contributor/assessments"
                    className="text-xs font-semibold text-[#3B63F5] hover:underline"
                  >
                    View all
                  </Link>
                </div>

                {assessments.length === 0 ? (
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-5 text-sm text-[#737B91]">
                    No assessments are assigned or active yet. Qualification modules
                    will appear here once configured by the platform.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {assessments.map((ass) => (
                      <div
                        key={ass.id}
                        className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#192448] truncate">
                            {ass.title}
                          </div>
                          <div className="text-xs text-[#737B91] mt-0.5">
                            {ass.category} · {ass.formatSummary}
                          </div>
                        </div>
                        <LinkButton
                          to={`/contributor/assessments/${ass.id}`}
                          variant="secondary"
                          size="sm"
                        >
                          Inspect
                        </LinkButton>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2">
                    <Compass className="w-4.5 h-4.5 text-[#7143EC]" />
                    <h3 className="font-display text-lg font-bold text-[#192448]">
                      Recommended Opportunities
                    </h3>
                  </div>
                  <Link
                    to="/contributor/opportunities"
                    className="text-xs font-semibold text-[#3B63F5] hover:underline"
                  >
                    Discover all
                  </Link>
                </div>

                {opportunities.length === 0 ? (
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2">
                    <p className="text-sm font-semibold text-[#192448]">
                      No published opportunities available yet
                    </p>
                    <p className="text-xs text-[#737B91] leading-relaxed">
                      Only approved and published roles appear here. Complete your
                      profile and verification steps so you are ready when catalog
                      roles are published.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {opportunities.map((opp) => (
                      <Link
                        key={opp.id}
                        to={`/opportunities/${opp.slug}`}
                        className="block rounded-xl bg-[#F8F8FF] border border-[#ECECF5] hover:border-[#3B63F5]/40 p-4"
                      >
                        <div className="text-sm font-semibold text-[#192448]">
                          {opp.title}
                        </div>
                        <div className="text-xs text-[#737B91] mt-0.5">
                          {opp.category}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* D & E: Active Projects + Recent Submissions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <FolderKanban className="w-4.5 h-4.5 text-[#3B63F5]" />
                  <h3 className="font-display text-lg font-bold text-[#192448]">
                    Active Projects
                  </h3>
                </div>
                <Link
                  to="/contributor/projects"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  My Projects
                </Link>
              </div>
              {projects.length === 0 ? (
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-5 text-sm text-[#737B91]">
                  You have no assigned projects yet. Qualifying for a project
                  requires meeting its eligibility, verification, and assessment
                  criteria.
                </div>
              ) : (
                <div className="space-y-3">
                  {projects.map((proj) => (
                    <div
                      key={proj.id}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#192448] truncate">
                            {proj.title}
                          </span>
                          <StatusTag
                            label={proj.status.replace(/_/g, ' ')}
                            tone={proj.status === 'active' ? 'success' : 'lavender'}
                          />
                        </div>
                        <div className="text-xs text-[#737B91] mt-0.5">
                          {proj.category}
                        </div>
                      </div>
                      <LinkButton
                        to={`/contributor/projects/${proj.id}`}
                        variant="secondary"
                        size="sm"
                      >
                        Open
                      </LinkButton>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4.5 h-4.5 text-[#7143EC]" />
                  <h3 className="font-display text-lg font-bold text-[#192448]">
                    Recent Submissions
                  </h3>
                </div>
                <Link
                  to="/contributor/submissions"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  View submissions
                </Link>
              </div>
              {submissions.length === 0 ? (
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-5 text-sm text-[#737B91]">
                  No task submissions recorded yet. Submitted tasks appear here with
                  their review status and feedback.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {submissions.slice(0, 4).map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#192448] truncate">
                          {sub.taskTitle}
                        </div>
                        <div className="text-xs font-mono-data text-[#737B91]">
                          {sub.submissionReference}
                        </div>
                      </div>
                      <StatusTag
                        label={sub.status.replace(/_/g, ' ')}
                        tone={sub.status === 'approved' ? 'success' : 'info'}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* F & G: Working Time + Earnings Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4.5 h-4.5 text-[#3B63F5]" />
                  <h3 className="font-display text-lg font-bold text-[#192448]">
                    Working Time
                  </h3>
                </div>
                <Link
                  to="/contributor/time"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  Open Time Tracker
                </Link>
              </div>
              {sessions.length === 0 ? (
                <p className="text-sm text-[#737B91]">
                  No working time sessions recorded. OppSift records only explicit
                  contributor-started sessions—never background monitoring.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                    <div className="text-xs text-[#737B91]">Recorded Preview Time</div>
                    <div className="font-mono-data text-xl font-bold text-[#192448] mt-1">
                      {formatDuration(totalRecordedSeconds)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                    <div className="text-xs text-[#737B91]">Approved Time</div>
                    <div className="font-mono-data text-xl font-bold text-[#192448] mt-1">
                      {formatDuration(totalApprovedSeconds)}
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4.5 h-4.5 text-[#7143EC]" />
                  <h3 className="font-display text-lg font-bold text-[#192448]">
                    Earnings Summary
                  </h3>
                </div>
                <Link
                  to="/contributor/earnings"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  View ledger
                </Link>
              </div>
              {!earnings ||
              (earnings.approved === 0 &&
                earnings.payable === 0 &&
                earnings.paid === 0 &&
                earnings.submitted === 0) ? (
                <p className="text-sm text-[#737B91]">
                  No earnings recorded yet. Approved task deliverables and approved
                  hourly sessions generate ledger entries after review.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                    <div className="text-xs text-[#737B91]">Approved</div>
                    <div className="font-mono-data text-xl font-bold text-[#192448] mt-1">
                      {earnings.currency} {earnings.approved.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                    <div className="text-xs text-[#737B91]">Paid</div>
                    <div className="font-mono-data text-xl font-bold text-[#192448] mt-1">
                      {earnings.currency} {earnings.paid.toFixed(2)}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* H & I: Notifications + Contributor Support */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Bell className="w-4.5 h-4.5 text-[#3B63F5]" />
                  <h3 className="font-display text-lg font-bold text-[#192448]">
                    Notifications
                  </h3>
                </div>
                <Link
                  to="/contributor/notifications"
                  className="text-xs font-semibold text-[#3B63F5] hover:underline"
                >
                  View all
                </Link>
              </div>
              {notifications.length === 0 ? (
                <p className="text-sm text-[#737B91]">No notifications right now.</p>
              ) : (
                <div className="space-y-2.5">
                  {notifications.slice(0, 3).map((n) => (
                    <Link
                      key={n.id}
                      to={n.actionHref || '/contributor/notifications'}
                      className="block rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 hover:border-[#3B63F5]/40"
                    >
                      <div className="text-sm font-semibold text-[#192448]">
                        {n.title}
                      </div>
                      <div className="text-xs text-[#737B91] mt-0.5">{n.summary}</div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-4.5 h-4.5 text-[#7143EC]" />
                  <h3 className="font-display text-lg font-bold text-[#192448]">
                    Contributor Support
                  </h3>
                </div>
                <p className="text-sm text-[#737B91] leading-relaxed">
                  Questions about assessments, identity verification, working-time
                  tracking, or compensation terms? Browse the Help Centre or prepare a
                  support request.
                </p>
              </div>
              <div>
                <LinkButton to="/contributor/support" variant="secondary" size="sm">
                  Open Support Centre
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
              </div>
            </section>
          </div>
        </div>
      )}
    </ContributorShell>
  );
}
