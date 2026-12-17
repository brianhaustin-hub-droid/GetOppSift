import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  Languages,
  Save,
  Scale,
  Send,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import {
  AssessmentAnswerPayload,
  AssessmentAttempt,
  AssessmentDefinition,
  AssessmentQuestion,
} from '../../types/contributorPlatform';

export function AssessmentWorkspacePage() {
  const { assessmentId = '' } = useParams();
  const navigate = useNavigate();
  const { adapter } = useContributorSession();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [definition, setDefinition] = useState<AssessmentDefinition | null>(null);
  const [attempt, setAttempt] = useState<AssessmentAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, AssessmentAnswerPayload>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [inWorkspace, setInWorkspace] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [saveLabel, setSaveLabel] = useState<string>('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [aRes, attRes] = await Promise.all([
          adapter.assessments.listAssessments(),
          adapter.assessments.listAttempts(),
        ]);
        if (cancelled) return;
        const found = (aRes.data || []).find((a) => a.id === assessmentId) || null;
        setDefinition(found);
        const existingAttempt = (attRes.data || []).find(
          (at) => at.assessmentId === assessmentId && at.status === 'in_progress',
        );
        if (existingAttempt) {
          setAttempt(existingAttempt);
          setAnswers(existingAttempt.answers || {});
        }
        if (found?.timeLimitMinutes) {
          setRemainingSeconds(found.timeLimitMinutes * 60);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load assessment.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter, assessmentId]);

  useEffect(() => {
    if (!inWorkspace || remainingSeconds === null || remainingSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [inWorkspace, remainingSeconds]);

  const handleSaveDraft = useCallback(async () => {
    if (!attempt) return;
    const res = await adapter.assessments.saveAttemptDraft(attempt.attemptId, answers);
    if (res.ok && res.data) {
      setAttempt(res.data);
      setSaveLabel(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    }
  }, [adapter, attempt, answers]);

  // Autosave on changes inside workspace
  useEffect(() => {
    if (!inWorkspace || !attempt) return;
    const id = window.setTimeout(() => {
      handleSaveDraft();
    }, 900);
    return () => window.clearTimeout(id);
  }, [answers, inWorkspace, attempt, handleSaveDraft]);

  async function handleStartOrResume() {
    if (!definition) return;
    setError(null);
    if (!attempt) {
      const res = await adapter.assessments.startAttempt(definition.id);
      if (!res.ok || !res.data) {
        setError(res.error?.message || 'Unable to start assessment attempt.');
        return;
      }
      setAttempt(res.data);
      setAnswers(res.data.answers || {});
    }
    setInWorkspace(true);
  }

  async function handleSubmitAssessment() {
    if (!attempt || !definition) return;
    setSubmitting(true);
    await adapter.assessments.saveAttemptDraft(attempt.attemptId, answers);
    const res = await adapter.assessments.submitAttempt(attempt.attemptId);
    setSubmitting(false);
    setConfirmOpen(false);
    if (!res.ok || !res.data) {
      setError(res.error?.message || 'Unable to submit assessment.');
      return;
    }
    navigate(`/contributor/assessments/${definition.id}/results/${res.data.attemptId}`);
  }

  function updateAnswer(questionId: string, patch: Partial<AssessmentAnswerPayload>) {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || { questionId }),
        ...patch,
        questionId,
        updatedAt: new Date().toISOString(),
      },
    }));
  }

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <ContributorShell
        title="Assessment"
        breadcrumbs={[{ label: 'Assessments', href: '/contributor/assessments' }, { label: 'Loading' }]}
      >
        <LoadingState label="Loading assessment details..." />
      </ContributorShell>
    );
  }

  if (!definition) {
    return (
      <ContributorShell
        title="Assessment Not Found"
        breadcrumbs={[{ label: 'Assessments', href: '/contributor/assessments' }, { label: 'Unavailable' }]}
      >
        <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center space-y-4">
          <AlertCircle className="w-8 h-8 text-[#7143EC] mx-auto" />
          <h2 className="font-display text-xl font-bold text-[#192448]">
            Assessment is unavailable
          </h2>
          <p className="text-sm text-[#737B91] max-w-md mx-auto">
            This assessment ID is not currently assigned or published in this environment.
          </p>
          <LinkButton to="/contributor/assessments" variant="secondary" size="sm">
            Return to Assessment Centre
          </LinkButton>
        </div>
      </ContributorShell>
    );
  }

  if (!inWorkspace) {
    return (
      <ContributorShell
        title={definition.title}
        breadcrumbs={[
          { label: 'Contributor', href: '/contributor/dashboard' },
          { label: 'Assessments', href: '/contributor/assessments' },
          { label: 'Instructions' },
        ]}
      >
        <div className="max-w-4xl space-y-6">
          <Link
            to="/contributor/assessments"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#737B91] hover:text-[#192448]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Assessment Centre
          </Link>

          <section className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#7143EC]">
                {definition.category}
              </span>
              {definition.isPracticePreview && (
                <StatusTag label="Practice preview (non-payable)" tone="lavender" />
              )}
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-2xl font-extrabold text-[#192448]">
                {definition.title}
              </h2>
              <p className="text-[15px] text-[#737B91] leading-relaxed">
                {definition.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-xs text-[#737B91]">Format</div>
                <div className="text-sm font-semibold text-[#192448] mt-1">
                  {definition.formatSummary}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-xs text-[#737B91]">Time Policy</div>
                <div className="text-sm font-semibold text-[#192448] mt-1">
                  {definition.timeLimitMinutes
                    ? `${definition.timeLimitMinutes} minutes`
                    : 'Untimed session'}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                <div className="text-xs text-[#737B91]">Save & Resume</div>
                <div className="text-sm font-semibold text-[#192448] mt-1">
                  {definition.allowSaveAndResume ? 'Supported' : 'Single sitting'}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Instructions & Guidelines
              </h3>
              <ul className="space-y-2 text-sm text-[#4C5570]">
                {definition.instructions.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#737B91]">
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                <div className="font-semibold text-[#192448]">Retake Policy</div>
                <p>{definition.retakePolicySummary}</p>
              </div>
              <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                <div className="font-semibold text-[#192448]">Accessibility & Support</div>
                <p>{definition.accessibilityNotes}</p>
              </div>
            </div>

            {error && <ErrorState message={error} />}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button variant="primary" onClick={handleStartOrResume}>
                {attempt ? 'Resume Assessment Workspace' : 'Enter Assessment Workspace'}
              </Button>
            </div>
          </section>
        </div>
      </ContributorShell>
    );
  }

  const questions = definition.questions;
  const currentQuestion = questions[activeIndex];
  const answeredCount = questions.filter((q) => {
    const a = answers[q.id];
    if (!a) return false;
    return Boolean(
      a.textResponse?.trim() ||
        a.codeText?.trim() ||
        a.comparisonChoice ||
        (a.selectedOptionIds && a.selectedOptionIds.length > 0) ||
        (a.flaggedIssues && a.flaggedIssues.length > 0),
    );
  }).length;
  const progressPercent =
    questions.length > 0 ? Math.round(((activeIndex + 1) / questions.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#F8F8FF] text-[#192448]">
      {/* Distraction-free Light-Theme Workspace Header */}
      <header className="sticky top-0 z-20 bg-white border-b border-[#ECECF5] px-4 sm:px-8 py-3.5">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInWorkspace(false)}
                className="text-xs font-semibold text-[#737B91] hover:text-[#192448]"
              >
                Instructions
              </button>
              <span className="text-[#ECECF5]">/</span>
              <span className="text-sm font-bold text-[#192448] truncate">
                {definition.title}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-3">
              <div className="w-36 h-1.5 rounded-full bg-[#ECECF5] overflow-hidden">
                <div
                  className="h-full oppsift-primary-gradient transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-xs font-mono-data text-[#737B91]">
                Question {activeIndex + 1} of {questions.length} · {answeredCount} answered
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {remainingSeconds !== null && (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-1.5 text-xs font-mono-data text-[#192448]">
                <Clock className="w-3.5 h-3.5 text-[#3B63F5]" />
                {formatTimer(remainingSeconds)}
              </div>
            )}
            {saveLabel && (
              <span className="hidden sm:inline text-xs text-[#737B91]">{saveLabel}</span>
            )}
            <Button variant="secondary" size="sm" onClick={handleSaveDraft}>
              <Save className="w-3.5 h-3.5" />
              Save Draft
            </Button>
            <Button variant="primary" size="sm" onClick={() => setConfirmOpen(true)}>
              <Send className="w-3.5 h-3.5" />
              Submit
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Question Navigator */}
        <aside className="lg:col-span-1 space-y-4">
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#737B91]">
              Question Navigator
            </div>
            <div className="grid grid-cols-5 lg:grid-cols-2 gap-2">
              {questions.map((q, idx) => {
                const isActive = idx === activeIndex;
                const hasAnswer = Boolean(answers[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`rounded-xl px-3 py-2 text-xs font-semibold border text-left transition-colors ${
                      isActive
                        ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                        : hasAnswer
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
                    }`}
                  >
                    Q{idx + 1}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#737B91] leading-relaxed">
              Official evaluation and qualification scoring always occurs on the server after submission.
            </p>
          </div>
        </aside>

        {/* Active Question Workspace */}
        <section className="lg:col-span-3 space-y-5">
          {currentQuestion && (
            <AssessmentQuestionRenderer
              question={currentQuestion}
              answer={answers[currentQuestion.id]}
              onChange={(patch) => updateAnswer(currentQuestion.id, patch)}
            />
          )}

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </Button>

            {activeIndex < questions.length - 1 ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setActiveIndex((i) => Math.min(questions.length - 1, i + 1))}
              >
                Next Question
                <ChevronRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={() => setConfirmOpen(true)}>
                Review & Submit Assessment
              </Button>
            )}
          </div>
        </section>
      </main>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#192448]/30 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-7 max-w-md w-full space-y-4 shadow-xl">
            <h3 className="font-display text-xl font-bold text-[#192448]">
              Submit Assessment?
            </h3>
            <p className="text-sm text-[#737B91] leading-relaxed">
              You have provided responses for {answeredCount} of {questions.length} questions. Official scoring and qualification review are processed server-side after submission.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmOpen(false)}
                disabled={submitting}
              >
                Return to Workspace
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSubmitAssessment}
                disabled={submitting}
              >
                {submitting ? 'Submitting...' : 'Confirm Submission'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AssessmentQuestionRenderer({
  question,
  answer,
  onChange,
}: {
  question: AssessmentQuestion;
  answer?: AssessmentAnswerPayload;
  onChange: (patch: Partial<AssessmentAnswerPayload>) => void;
}) {
  const selectedIds = answer?.selectedOptionIds || [];
  const flagged = answer?.flaggedIssues || [];
  const rubricScores = answer?.rubricScores || {};

  function toggleMulti(id: string) {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((item) => item !== id)
      : [...selectedIds, id];
    onChange({ selectedOptionIds: next });
  }

  function toggleFlag(flag: string) {
    const next = flagged.includes(flag)
      ? flagged.filter((f) => f !== flag)
      : [...flagged, flag];
    onChange({ flaggedIssues: next });
  }

  return (
    <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusTag label={question.format.replace(/_/g, ' ')} tone="lavender" />
        <span className="text-xs text-[#737B91]">{question.instructions}</span>
      </div>

      <h3 className="font-display text-lg font-bold text-[#192448] leading-snug">
        {question.prompt}
      </h3>

      {/* Format A: Multiple choice single / multiple */}
      {(question.format === 'multiple_choice_single' ||
        question.format === 'multiple_choice_multi') &&
        question.options && (
          <div className="space-y-2.5">
            {question.options.map((opt) => {
              const checked = selectedIds.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#F0EBFF]/60 border-[#7143EC]/40'
                      : 'bg-[#F8F8FF] border-[#ECECF5] hover:border-[#3B63F5]/30'
                  }`}
                >
                  <input
                    type={question.format === 'multiple_choice_single' ? 'radio' : 'checkbox'}
                    name={question.id}
                    checked={checked}
                    onChange={() =>
                      question.format === 'multiple_choice_single'
                        ? onChange({ selectedOptionIds: [opt.id] })
                        : toggleMulti(opt.id)
                    }
                    className="mt-1 text-[#3B63F5]"
                  />
                  <span className="text-sm text-[#192448]">{opt.label}</span>
                </label>
              );
            })}
          </div>
        )}

      {/* Format B: Written response */}
      {question.format === 'written_response' && (
        <textarea
          rows={6}
          value={answer?.textResponse || ''}
          onChange={(e) => onChange({ textResponse: e.target.value })}
          placeholder="Write your structured analytical response..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
        />
      )}

      {/* Format C: AI Output Comparison + Rubric */}
      {question.format === 'ai_output_comparison' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#3B63F5]">
                <Scale className="w-3.5 h-3.5" />
                Model Output A
              </div>
              <p className="text-sm text-[#192448] leading-relaxed">
                {question.modelOutputA}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7143EC]">
                <Scale className="w-3.5 h-3.5" />
                Model Output B
              </div>
              <p className="text-sm text-[#192448] leading-relaxed">
                {question.modelOutputB}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {(
              [
                ['model_a', 'Prefer Model A'],
                ['tie', 'Equally Strong / Tie'],
                ['model_b', 'Prefer Model B'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onChange({ comparisonChoice: val })}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                  answer?.comparisonChoice === val
                    ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/40'
                    : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {question.rubricDimensions && (
            <div className="space-y-2.5">
              {question.rubricDimensions.map((dim) => (
                <div
                  key={dim.id}
                  className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#192448]">{dim.label}</div>
                    <div className="text-[11px] text-[#737B91]">{dim.description}</div>
                  </div>
                  <select
                    value={rubricScores[dim.id] || ''}
                    onChange={(e) =>
                      onChange({
                        rubricScores: { ...rubricScores, [dim.id]: e.target.value },
                      })
                    }
                    className="rounded-lg border border-[#ECECF5] bg-white px-2.5 py-1.5 text-xs text-[#192448]"
                  >
                    <option value="">Select rating...</option>
                    <option value="strong">Strong</option>
                    <option value="acceptable">Acceptable</option>
                    <option value="needs_improvement">Needs improvement</option>
                  </select>
                </div>
              ))}
            </div>
          )}

          <textarea
            rows={4}
            value={answer?.textResponse || ''}
            onChange={(e) => onChange({ textResponse: e.target.value })}
            placeholder="Justify your comparison selection and rubric ratings..."
            className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />
        </div>
      )}

      {/* Format D: Fact checking */}
      {question.format === 'fact_checking' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
            <div className="text-xs font-semibold text-[#7143EC]">Statement Under Review</div>
            <p className="text-sm text-[#192448] leading-relaxed">{question.claimText}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              'Factual error',
              'Unsupported claim',
              'Misleading scope',
              'Contradiction',
            ].map((flag) => (
              <button
                key={flag}
                type="button"
                onClick={() => toggleFlag(flag)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                  flagged.includes(flag)
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
                }`}
              >
                {flag}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            value={answer?.textResponse || ''}
            onChange={(e) => onChange({ textResponse: e.target.value })}
            placeholder="Document exact inaccuracies and corrected facts..."
            className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />
        </div>
      )}

      {/* Format E: Editing and rewriting */}
      {question.format === 'editing_rewriting' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#737B91]">
              <FileText className="w-3.5 h-3.5" />
              Original Draft
            </div>
            <p className="text-sm text-[#192448]">{question.sourceText}</p>
          </div>
          <textarea
            rows={5}
            value={answer?.textResponse || ''}
            onChange={(e) => onChange({ textResponse: e.target.value })}
            placeholder="Provide your edited and rewritten version..."
            className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />
        </div>
      )}

      {/* Format F: Coding (strictly static — zero execution) */}
      {question.format === 'coding' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5]">
              <Code2 className="w-4 h-4" />
              Static Code Review & Authoring (No Browser Execution)
            </div>
            <select
              value={answer?.codeLanguage || question.allowedLanguages?.[0] || 'TypeScript'}
              onChange={(e) => onChange({ codeLanguage: e.target.value })}
              className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs font-medium text-[#192448]"
            >
              {(question.allowedLanguages || ['TypeScript', 'Python', 'JavaScript']).map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          {question.starterCode && (
            <pre className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs font-mono-data text-[#192448] overflow-x-auto">
              {question.starterCode}
            </pre>
          )}

          {question.testSpecification && (
            <div className="rounded-xl bg-[#F0EBFF]/50 border border-[#7143EC]/20 p-3.5 text-xs text-[#192448]">
              <span className="font-semibold">Specification: </span>
              {question.testSpecification}
            </div>
          )}

          <textarea
            rows={8}
            value={answer?.codeText ?? question.starterCode ?? ''}
            onChange={(e) => onChange({ codeText: e.target.value })}
            spellCheck={false}
            className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 font-mono-data text-xs text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />

          <textarea
            rows={3}
            value={answer?.textResponse || ''}
            onChange={(e) => onChange({ textResponse: e.target.value })}
            placeholder="Summarize identified bugs and rationale..."
            className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />
        </div>
      )}

      {/* Format G: Language / Translation */}
      {question.format === 'language' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7143EC]">
              <Languages className="w-3.5 h-3.5" />
              Source Text
            </div>
            <p className="text-sm text-[#192448]">{question.sourceText}</p>
          </div>
          <textarea
            rows={5}
            value={answer?.textResponse || ''}
            onChange={(e) => onChange({ textResponse: e.target.value })}
            placeholder="Provide localized output and brief register/style notes..."
            className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />
        </div>
      )}

      {/* Format H: Domain specialist */}
      {question.format === 'domain_specialist' && (
        <div className="space-y-4">
          {question.domainContext && (
            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#4C5570]">
              <span className="font-semibold text-[#192448]">Domain Context: </span>
              {question.domainContext}
            </div>
          )}
          <textarea
            rows={7}
            value={answer?.textResponse || ''}
            onChange={(e) => onChange({ textResponse: e.target.value })}
            placeholder="Provide a domain-specific analytical response..."
            className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />
        </div>
      )}
    </div>
  );
}
