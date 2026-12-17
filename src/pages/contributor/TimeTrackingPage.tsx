import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Info,
  Pause,
  Play,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { Button } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag, StatusTone } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { Project, Task, TimeSession, TimeSessionState } from '../../types/contributorPlatform';
import { formatInternationalDate } from '../../utils/formatters';

const SESSION_STATES: Array<{
  state: TimeSessionState;
  label: string;
  tone: StatusTone;
}> = [
  { state: 'not_started', label: 'Not started', tone: 'neutral' },
  { state: 'running', label: 'Running', tone: 'info' },
  { state: 'paused', label: 'Paused', tone: 'warning' },
  { state: 'submitted', label: 'Submitted', tone: 'lavender' },
  { state: 'awaiting_approval', label: 'Awaiting approval', tone: 'lavender' },
  { state: 'approved', label: 'Approved', tone: 'success' },
  { state: 'disputed', label: 'Disputed', tone: 'danger' },
];

function formatHMS(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TimeTrackingPage() {
  const { adapter } = useContributorSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<TimeSession[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [sRes, pRes, tRes] = await Promise.all([
          adapter.timeTracking.listSessions(),
          adapter.projects.listProjects(),
          adapter.tasks.listTasks(),
        ]);
        if (cancelled) return;
        setSessions(sRes.data || []);
        const pList = pRes.data || [];
        setProjects(pList);
        if (pList[0]) setSelectedProjectId(pList[0].id);
        setTasks((tRes.data || []).map((x) => x.task));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load time tracking.');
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

  const activeSession = useMemo(
    () => sessions.find((s) => s.state === 'running' || s.state === 'paused') || null,
    [sessions],
  );

  useEffect(() => {
    if (!activeSession || activeSession.state !== 'running') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  function computeDisplaySeconds(session: TimeSession): number {
    if (session.state !== 'running') return session.activeSeconds;
    const lastEvent = session.events[session.events.length - 1];
    const runningDelta = lastEvent
      ? Math.max(0, Math.floor((nowMs - Date.parse(lastEvent.clientTimestamp)) / 1000))
      : 0;
    return session.activeSeconds + runningDelta;
  }

  async function refreshSessions() {
    const res = await adapter.timeTracking.listSessions();
    if (res.data) setSessions(res.data);
  }

  async function handleStart() {
    setActionNotice(null);
    if (!selectedProjectId) {
      setActionNotice('Select an eligible hourly project before starting a timer session.');
      return;
    }
    const res = await adapter.timeTracking.startSession(
      selectedProjectId,
      selectedTaskId || null,
    );
    if (!res.ok) {
      setActionNotice(res.error?.message || 'Time session tracking requires a connected backend.');
      return;
    }
    await refreshSessions();
  }

  async function handlePause(id: string) {
    const res = await adapter.timeTracking.pauseSession(id);
    if (res.ok) await refreshSessions();
  }

  async function handleResume(id: string) {
    const res = await adapter.timeTracking.resumeSession(id);
    if (res.ok) await refreshSessions();
  }

  async function handleEnd(id: string) {
    const res = await adapter.timeTracking.endSession(id, true);
    if (res.ok) {
      await refreshSessions();
      setActionNotice(
        'Session ended and recorded as awaiting approval. Server validation determines approved payable hours.',
      );
    }
  }

  return (
    <ContributorShell
      title="Working Time"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Working Time' },
      ]}
    >
      {loading ? (
        <LoadingState label="Loading transparent time tracker..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-6">
          {/* Transparency Guarantee */}
          <section className="rounded-2xl bg-[#F0EBFF]/60 border border-[#7143EC]/25 p-5 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#7143EC] shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm text-[#192448]">
              <p className="font-bold">Transparent Contributor-Controlled Time Tracking</p>
              <p className="text-xs text-[#4C5570] leading-relaxed">
                OppSift never performs hidden screen capture, keystroke logging, or silent background monitoring. Time tracking only runs when you explicitly press Start. Hourly work is governed by approved session duration; task-based assignments are compensated per approved deliverable.
              </p>
            </div>
          </section>

          {/* Timer Controls */}
          <section className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4.5 h-4.5 text-[#3B63F5]" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#737B91]">
                    Session Timer
                  </span>
                  {activeSession && (
                    <StatusTag
                      label={activeSession.state.replace(/_/g, ' ')}
                      tone={activeSession.state === 'running' ? 'info' : 'warning'}
                    />
                  )}
                </div>
                <div className="font-mono-data text-4xl sm:text-5xl font-extrabold text-[#192448]">
                  {activeSession ? formatHMS(computeDisplaySeconds(activeSession)) : '00:00:00'}
                </div>
                <p className="text-xs text-[#737B91]">
                  {activeSession
                    ? `${activeSession.projectTitle}${activeSession.taskTitle ? ` · ${activeSession.taskTitle}` : ''}`
                    : 'Select an eligible project and press Start when beginning active hourly work.'}
                </p>
              </div>

              <div className="space-y-3 w-full lg:w-auto lg:min-w-[320px]">
                {!activeSession ? (
                  <>
                    <select
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448]"
                    >
                      <option value="">
                        {projects.length === 0
                          ? 'No eligible projects assigned'
                          : 'Select project...'}
                      </option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedTaskId}
                      onChange={(e) => setSelectedTaskId(e.target.value)}
                      className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448]"
                    >
                      <option value="">General project work (optional task)</option>
                      {tasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>

                    <Button variant="primary" className="w-full" onClick={handleStart}>
                      <Play className="w-4 h-4" />
                      Start Working Session
                    </Button>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    {activeSession.state === 'running' ? (
                      <Button
                        variant="secondary"
                        onClick={() => handlePause(activeSession.id)}
                      >
                        <Pause className="w-4 h-4" />
                        Pause Timer
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        onClick={() => handleResume(activeSession.id)}
                      >
                        <Play className="w-4 h-4" />
                        Resume Timer
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => handleEnd(activeSession.id)}
                    >
                      <Square className="w-4 h-4" />
                      End & Submit Session
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {actionNotice && (
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-4 py-3 text-xs text-[#192448] flex items-start gap-2">
                <Info className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                <span>{actionNotice}</span>
              </div>
            )}
          </section>

          {/* Session History & Event Audit */}
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#192448]">
                Recorded Time Sessions
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {SESSION_STATES.map((st) => (
                  <StatusTag key={st.state} label={st.label} tone={st.tone} />
                ))}
              </div>
            </div>

            {sessions.length === 0 ? (
              <p className="text-sm text-[#737B91] py-4">
                No time sessions recorded yet. Explicitly started sessions and their start/pause/end event timestamps appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {sessions.map((s) => {
                  const tone =
                    SESSION_STATES.find((x) => x.state === s.state)?.tone || 'neutral';
                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-[#192448]">
                            {s.projectTitle}
                          </div>
                          <div className="text-xs text-[#737B91]">
                            {s.taskTitle || 'General session'} ·{' '}
                            {s.startedAt ? formatInternationalDate(s.startedAt) : 'Not started'}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-data text-sm font-bold text-[#192448]">
                            {formatHMS(computeDisplaySeconds(s))}
                          </span>
                          <StatusTag
                            label={s.state.replace(/_/g, ' ')}
                            tone={tone}
                          />
                        </div>
                      </div>
                      <div className="text-[11px] text-[#737B91]">
                        Events: {s.events.map((e) => e.eventType).join(' → ')} · {s.ruleNotice}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </ContributorShell>
  );
}
