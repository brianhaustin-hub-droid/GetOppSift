import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { ProjectTraining } from '../../types/contributorPlatform';

export function ProjectOnboardingPage() {
  const { projectId = '' } = useParams();
  const navigate = useNavigate();
  const { adapter } = useContributorSession();

  const [loading, setLoading] = useState(true);
  const [training, setTraining] = useState<ProjectTraining | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [knowledgeAnswer, setKnowledgeAnswer] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await adapter.projects.getTraining(projectId);
      if (cancelled) return;
      setTraining(res.data || null);
      if (res.data?.acknowledgementAccepted) {
        setAcknowledged(true);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter, projectId]);

  if (loading) {
    return (
      <ContributorShell
        title="Project Training"
        breadcrumbs={[{ label: 'My Projects', href: '/contributor/projects' }, { label: 'Training' }]}
      >
        <LoadingState label="Loading project onboarding curriculum..." />
      </ContributorShell>
    );
  }

  if (!training || training.steps.length === 0) {
    return (
      <ContributorShell
        title="Project Training Unavailable"
        breadcrumbs={[{ label: 'My Projects', href: '/contributor/projects' }, { label: 'Training' }]}
      >
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 max-w-2xl space-y-4">
          <h2 className="font-display text-xl font-bold text-[#192448]">
            No project training assigned
          </h2>
          <p className="text-sm text-[#737B91]">
            Guided training steps are displayed once you are invited or eligible for a project workflow.
          </p>
          <LinkButton to="/contributor/projects" variant="secondary" size="sm">
            Return to My Projects
          </LinkButton>
        </div>
      </ContributorShell>
    );
  }

  const currentStep = training.steps[activeStepIdx];
  const isCompleted = training.completedStepIds.includes(currentStep.id);
  const progressPct = Math.round(
    (training.completedStepIds.length / training.steps.length) * 100,
  );

  async function handleCompleteCurrentAndNext() {
    if (!training) return;
    setError(null);
    if (currentStep.knowledgeQuestion && !knowledgeAnswer) {
      setError('Select an answer for the knowledge check before advancing.');
      return;
    }
    const res = await adapter.projects.completeTrainingStep(projectId, currentStep.id);
    if (!res.ok) {
      setError(res.error?.message || 'Unable to record training step.');
      return;
    }
    if (res.data) setTraining(res.data);

    if (activeStepIdx < training.steps.length - 1) {
      setActiveStepIdx((i) => i + 1);
    }
  }

  async function handleFinishOnboarding() {
    setError(null);
    if (!acknowledged) {
      setError('Confirm the final training acknowledgement before completing onboarding.');
      return;
    }
    await adapter.projects.completeTrainingStep(projectId, currentStep.id);
    const res = await adapter.projects.completeTrainingOnboarding(projectId);
    if (!res.ok) {
      setError(res.error?.message || 'Unable to complete onboarding.');
      return;
    }
    if (res.data) setTraining(res.data);
    navigate(`/contributor/projects/${projectId}`);
  }

  return (
    <ContributorShell
      title="Guided Project Training"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'My Projects', href: '/contributor/projects' },
        { label: 'Onboarding' },
      ]}
    >
      <div className="max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/contributor/projects/${projectId}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#737B91] hover:text-[#192448]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Project Detail
          </Link>
          <StatusTag
            label={`${training.completedStepIds.length}/${training.steps.length} steps (${progressPct}%)`}
            tone={training.completedAt ? 'success' : 'lavender'}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <aside className="lg:col-span-1 rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-2 h-fit">
            <div className="flex items-center gap-2 px-2 py-1 text-xs font-semibold uppercase tracking-wider text-[#737B91]">
              <GraduationCap className="w-4 h-4 text-[#7143EC]" />
              10-Step Curriculum
            </div>
            <div className="space-y-1">
              {training.steps.map((step, idx) => {
                const done = training.completedStepIds.includes(step.id);
                const active = idx === activeStepIdx;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveStepIdx(idx)}
                    className={`w-full rounded-xl px-3 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? 'bg-[#F0EBFF] text-[#7143EC] font-semibold'
                        : done
                          ? 'bg-emerald-50/70 text-emerald-800'
                          : 'text-[#737B91] hover:bg-[#F8F8FF] hover:text-[#192448]'
                    }`}
                  >
                    <span className="truncate">{step.title}</span>
                    {done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="lg:col-span-3 rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#7143EC]">
                  Step {activeStepIdx + 1} of {training.steps.length}
                </span>
                {isCompleted && <StatusTag label="Completed" tone="success" />}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#192448]">
                {currentStep.title}
              </h2>
              <p className="text-sm text-[#737B91]">{currentStep.summary}</p>
            </div>

            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 text-sm text-[#192448] leading-relaxed">
              {currentStep.body}
            </div>

            {currentStep.examplePrompt && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                  <div className="font-semibold text-[#3B63F5]">Example Prompt</div>
                  <p className="text-[#192448]">{currentStep.examplePrompt}</p>
                </div>
                <div className="rounded-xl bg-[#F0EBFF]/50 border border-[#7143EC]/20 p-4 space-y-1">
                  <div className="font-semibold text-[#7143EC]">Expected Evaluation</div>
                  <p className="text-[#192448]">{currentStep.exampleEvaluation}</p>
                </div>
              </div>
            )}

            {currentStep.knowledgeQuestion && (
              <div className="rounded-2xl border border-[#ECECF5] p-5 space-y-3">
                <div className="text-sm font-semibold text-[#192448]">
                  {currentStep.knowledgeQuestion.prompt}
                </div>
                <div className="space-y-2">
                  {currentStep.knowledgeQuestion.options.map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-start gap-2.5 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-sm text-[#192448] cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="knowledge-check"
                        checked={knowledgeAnswer === opt.id}
                        onChange={() => setKnowledgeAnswer(opt.id)}
                        className="mt-1"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {activeStepIdx === training.steps.length - 1 && (
              <label className="flex items-start gap-2.5 rounded-2xl bg-[#F0EBFF]/50 border border-[#7143EC]/25 p-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-1"
                />
                <span className="text-sm text-[#192448]">
                  I have reviewed all project guidelines, examples, and quality expectations and will complete assigned tasks independently.
                </span>
              </label>
            )}

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
              <Button
                variant="secondary"
                size="sm"
                disabled={activeStepIdx === 0}
                onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft className="w-4 h-4" />
                Previous Step
              </Button>

              {activeStepIdx < training.steps.length - 1 ? (
                <Button variant="primary" size="sm" onClick={handleCompleteCurrentAndNext}>
                  Mark Complete & Continue
                  <ChevronRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button variant="primary" size="sm" onClick={handleFinishOnboarding}>
                  Complete Project Training
                  <CheckCircle2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          </section>
        </div>
      </div>
    </ContributorShell>
  );
}
