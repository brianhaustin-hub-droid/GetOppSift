import React, { useEffect, useState } from 'react';
import { BookOpen, Compass, FileCheck2, Plus, Upload } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Button } from '../../components/buttons/Button';
import { AdminShell } from '../../components/admin/AdminShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { EmptyState, LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import { Opportunity } from '../../types/opportunity';
import {
  AdminAssessmentDefinition,
  AdminQuestionBankItem,
} from '../../types/platformExtended';

const SAMPLE_CSV_TEMPLATE = `title,slug,category,compensationModel,rateMin,rateMax,currency,eligibleCountries,skills,experienceLevel,description
TypeScript Code Review Evaluator,typescript-code-review-eval,Coding and Software Engineering,hourly,40,65,USD,Global (Remote),TypeScript|Code Review,senior,Evaluate candidate TypeScript patches and architectural explanations against structured quality rubrics.
Bilingual French-English AI Safety Reviewer,fr-en-ai-safety-reviewer,Language and Localization,hourly,30,48,USD,Canada|France|United Kingdom,Translation|Safety Evaluation,intermediate,Assess bilingual model responses for tone nuance factual safety and cultural localization.`;

export function AdminOpportunitiesPage({ createMode = false }: { createMode?: boolean }) {
  const { opportunityId } = useParams();
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [csvText, setCsvText] = useState(SAMPLE_CSV_TEMPLATE);
  const [publishOnImport, setPublishOnImport] = useState(false);
  const [importReport, setImportReport] = useState<{
    totalRows: number;
    validCount: number;
    errorCount: number;
    rows: Array<{ rowNumber: number; slug: string; title: string; status: string; error?: string }>;
  } | null>(null);
  const [single, setSingle] = useState({ slug: '', title: '', category: 'Response evaluation', description: '', min: '', max: '' });

  async function handleCreateSingle(e: React.FormEvent) {
    e.preventDefault();
    const res = await platformApiFetch<{ opportunity: Opportunity }>('/api/v1/admin/opportunities', {
      method: 'POST',
      token: sessionToken,
      body: {
        slug: single.slug.trim(),
        title: single.title.trim(),
        category: single.category.trim(),
        description: single.description.trim(),
        compensationMin: single.min === '' ? null : Number(single.min),
        compensationMax: single.max === '' ? null : Number(single.max),
      },
    });
    if (res.ok && res.data?.opportunity) {
      setOpportunities((prev) => [res.data!.opportunity, ...prev]);
      setSingle({ slug: '', title: '', category: 'Response evaluation', description: '', min: '', max: '' });
      pushToast({ tone: 'success', title: 'Draft opportunity created' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to create opportunity', description: res.error?.message });
    }
  }

  async function handleOpportunityStatus(id: string, status: 'published' | 'archived') {
    const res = await platformApiFetch<{ opportunity: Opportunity }>('/api/v1/admin/opportunities/' + id + '/status', {
      method: 'POST',
      token: sessionToken,
      body: { status },
    });
    if (res.ok && res.data?.opportunity) {
      setOpportunities((prev) => prev.map((o) => (o.id === id ? res.data!.opportunity : o)));
      pushToast({ tone: 'success', title: `Opportunity ${status}` });
    } else {
      pushToast({ tone: 'error', title: 'Status update failed', description: res.error?.message });
    }
  }

  async function loadOpps() {
    setLoading(true);
    const res = await platformApiFetch<{ opportunities: Opportunity[] }>(
      '/api/v1/admin/opportunities',
      { token: sessionToken },
    );
    setOpportunities(res.data?.opportunities || []);
    setLoading(false);
  }

  useEffect(() => {
    void loadOpps();
  }, [sessionToken]);

  async function handleCsvImport(dryRun: boolean) {
    const res = await platformApiFetch<{ report: typeof importReport }>(
      '/api/v1/admin/opportunities/import-csv',
      {
        method: 'POST',
        token: sessionToken,
        body: { csvText, publishImmediately: publishOnImport, dryRun },
      },
    );
    if (res.ok && res.data) {
      setImportReport(res.data.report);
      pushToast({
        tone: dryRun ? 'info' : 'success',
        title: dryRun ? 'CSV dry-run validated' : 'Opportunities imported to catalogue',
        description: `${res.data.report?.validCount || 0} valid rows, ${res.data.report?.errorCount || 0} errors.`,
      });
      if (!dryRun) void loadOpps();
    } else {
      pushToast({ tone: 'error', title: 'CSV import failed', description: res.error?.message });
    }
  }

  const focused = opportunityId
    ? opportunities.find((o) => o.id === opportunityId || o.slug === opportunityId)
    : null;

  return (
    <AdminShell
      title={createMode ? 'Import / Author Opportunities' : focused ? focused.title : 'Opportunities & 750-Role CSV Importer'}
      subtitle="Manage OppSift's structured opportunity catalogue with row-level CSV validation, draft-before-publish workflow, and duplicate slug checks."
    >
      <div className="space-y-6">
        {createMode && (
          <form onSubmit={handleCreateSingle} className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#192448]">Create Single Draft Opportunity</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required minLength={4} placeholder="Title" value={single.title} onChange={(e) => setSingle((f) => ({ ...f, title: e.target.value }))} className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" />
              <input required pattern="[a-z0-9-]+" placeholder="slug-with-hyphens" value={single.slug} onChange={(e) => setSingle((f) => ({ ...f, slug: e.target.value.toLowerCase() }))} className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" />
              <input required placeholder="Category" value={single.category} onChange={(e) => setSingle((f) => ({ ...f, category: e.target.value }))} className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2"><input type="number" min={0} placeholder="Min pay" value={single.min} onChange={(e) => setSingle((f) => ({ ...f, min: e.target.value }))} className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /><input type="number" min={0} placeholder="Max pay" value={single.max} onChange={(e) => setSingle((f) => ({ ...f, max: e.target.value }))} className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" /></div>
            </div>
            <textarea required minLength={10} rows={3} placeholder="Description" value={single.description} onChange={(e) => setSingle((f) => ({ ...f, description: e.target.value }))} className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm" />
            <Button type="submit" variant="primary" size="sm">Create Draft Opportunity</Button>
          </form>
        )}
        <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#192448] flex items-center gap-2">
                <Upload className="w-4.5 h-4.5 text-[#3B63F5]" />
                Bulk CSV Importer (750+ Role Catalogue Pipeline)
              </h2>
              <p className="text-xs text-[#737B91] mt-0.5">
                Validates schema, sanitizes formula cells, checks unique slugs, and supports Dry Run before publishing to `/opportunities`.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#192448] cursor-pointer">
              <input
                type="checkbox"
                checked={publishOnImport}
                onChange={(e) => setPublishOnImport(e.target.checked)}
              />
              Publish imported roles immediately
            </label>
          </div>

          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-xs font-mono-data text-[#192448]"
          />

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => void handleCsvImport(true)}>
              Validate CSV (Dry Run)
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleCsvImport(false)}>
              Commit Valid Rows to Catalogue
            </Button>
          </div>

          {importReport && (
            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2 text-xs">
              <div className="font-semibold text-[#192448]">
                Import Report: {importReport.validCount} valid · {importReport.errorCount} errors ({importReport.totalRows} total)
              </div>
              {importReport.rows.map((r) => (
                <div key={`${r.rowNumber}-${r.slug}`} className="flex items-center justify-between gap-2">
                  <span>
                    Row {r.rowNumber}: <strong>{r.title || r.slug}</strong>
                  </span>
                  <StatusTag
                    label={r.status === 'valid' ? 'Valid' : r.error || 'Error'}
                    tone={r.status === 'valid' ? 'success' : 'danger'}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#192448]">
            Catalogue Entries ({opportunities.length})
          </h3>
          {loading ? (
            <LoadingState label="Loading catalogue..." />
          ) : opportunities.length === 0 ? (
            <EmptyState
              icon={<Compass className="w-6 h-6" />}
              title="Catalogue is intentionally empty"
              description="Use the validated CSV importer above to stage drafts or publish structured roles to the public /opportunities directory."
            />
          ) : (
            <div className="space-y-3">
              {opportunities.map((opp) => (
                <div
                  key={opp.id}
                  className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-[#192448]">{opp.title}</div>
                    <div className="text-xs text-[#737B91]">
                      /{opp.slug} · {opp.category} · {opp.currency} {opp.compensationMin ?? 'TBD'}–{opp.compensationMax ?? 'TBD'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusTag
                      label={opp.publicationStatus}
                      tone={opp.publicationStatus === 'published' ? 'success' : 'neutral'}
                    />
                    {(opp.publicationStatus === 'draft' || opp.publicationStatus === 'pending_approval') && (
                      <Button variant="primary" size="sm" onClick={() => handleOpportunityStatus(opp.id, 'published')}>Publish</Button>
                    )}
                    {opp.publicationStatus !== 'archived' && (
                      <Button variant="secondary" size="sm" onClick={() => handleOpportunityStatus(opp.id, 'archived')}>Archive</Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}

export function AdminAssessmentsAndBankPage({
  view = 'assessments',
}: {
  view?: 'assessments' | 'question_bank' | 'builder' | 'reviews';
}) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [assessments, setAssessments] = useState<AdminAssessmentDefinition[]>([]);
  const [questions, setQuestions] = useState<AdminQuestionBankItem[]>([]);

  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQDomain, setNewQDomain] = useState('AI Response Evaluation');
  const [newQRubric, setNewQRubric] = useState('Accuracy-first grading against verified sources.');

  const [newAssmTitle, setNewAssmTitle] = useState('');

  async function loadAll() {
    setLoading(true);
    const res = await platformApiFetch<{
      assessments: AdminAssessmentDefinition[];
      questionBank: AdminQuestionBankItem[];
    }>('/api/v1/admin/assessments', { token: sessionToken });
    setAssessments(res.data?.assessments || []);
    setQuestions(res.data?.questionBank || []);
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
  }, [sessionToken]);

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (newQPrompt.trim().length < 10) return;
    const res = await platformApiFetch<{ question: AdminQuestionBankItem }>(
      '/api/v1/admin/question-bank',
      {
        method: 'POST',
        token: sessionToken,
        body: {
          domain: newQDomain,
          format: 'written_critique',
          difficulty: 'intermediate',
          prompt: newQPrompt.trim(),
          rubricNotes: newQRubric.trim(),
          tags: [newQDomain],
        },
      },
    );
    if (res.ok && res.data) {
      setQuestions((prev) => [res.data!.question, ...prev]);
      setNewQPrompt('');
      pushToast({ tone: 'success', title: 'Question added to Question Bank' });
    }
  }

  async function handleAssessmentStatus(id: string, status: 'published' | 'archived') {
    const res = await platformApiFetch<{ assessment: AdminAssessmentDefinition }>('/api/v1/admin/assessments/' + id + '/status', {
      method: 'PATCH',
      token: sessionToken,
      body: { status },
    });
    if (res.ok && res.data?.assessment) {
      setAssessments((prev) => prev.map((a) => (a.id === id ? res.data!.assessment : a)));
      pushToast({ tone: 'success', title: `Assessment ${status}` });
    } else {
      pushToast({ tone: 'error', title: 'Assessment status update failed', description: res.error?.message });
    }
  }

  async function handleCreateAssessment(e: React.FormEvent) {
    e.preventDefault();
    if (newAssmTitle.trim().length < 4 || questions.length === 0) return;
    const res = await platformApiFetch<{ assessment: AdminAssessmentDefinition }>(
      '/api/v1/admin/assessments',
      {
        method: 'POST',
        token: sessionToken,
        body: {
          title: newAssmTitle.trim(),
          category: 'AI Response Evaluation',
          version: '1.0-draft',
          passingScorePercent: 80,
          timeLimitMinutes: 30,
          questionIds: questions.slice(0, 3).map((q) => q.id),
        },
      },
    );
    if (res.ok && res.data) {
      setAssessments((prev) => [res.data!.assessment, ...prev]);
      setNewAssmTitle('');
      pushToast({ tone: 'success', title: 'Assessment version drafted' });
    }
  }

  return (
    <AdminShell
      title={
        view === 'question_bank'
          ? 'Assessment Question Bank'
          : view === 'builder'
            ? 'Assessment Builder'
            : view === 'reviews'
              ? 'Human Assessment Grading Queue'
              : 'Assessments Governance'
      }
      subtitle="Author reusable rubric questions, publish versioned contributor calibration assessments, and inspect server-side scoring rules."
    >
      {loading ? (
        <LoadingState label="Loading assessments & question bank..." />
      ) : view === 'reviews' ? (
        <EmptyState
          icon={<FileCheck2 className="w-6 h-6" />}
          title="No open-ended assessment responses awaiting grading"
          description="Official contributor written-response and coding assessments appear here once live server assessment sessions are submitted."
        />
      ) : (
        <div className="space-y-6">
          {(view === 'question_bank' || view === 'builder') && (
            <form
              onSubmit={handleAddQuestion}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-[#192448] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#3B63F5]" />
                Add Question to Bank
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newQDomain}
                  onChange={(e) => setNewQDomain(e.target.value)}
                  className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={newQRubric}
                  onChange={(e) => setNewQRubric(e.target.value)}
                  className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm"
                />
              </div>
              <textarea
                rows={2}
                value={newQPrompt}
                onChange={(e) => setNewQPrompt(e.target.value)}
                placeholder="Write a clear calibration prompt (10+ characters)..."
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm"
              />
              <Button type="submit" variant="secondary" size="sm">
                <Plus className="w-3.5 h-3.5" />
                Save Question
              </Button>
            </form>
          )}

          {(view === 'assessments' || view === 'builder') && (
            <form
              onSubmit={handleCreateAssessment}
              className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col sm:flex-row gap-3 items-end"
            >
              <label className="flex-1 w-full space-y-1">
                <span className="text-xs font-semibold text-[#192448]">
                  Draft New Versioned Assessment (using approved bank questions)
                </span>
                <input
                  type="text"
                  value={newAssmTitle}
                  onChange={(e) => setNewAssmTitle(e.target.value)}
                  placeholder="Assessment title..."
                  className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2 text-sm"
                />
              </label>
              <Button type="submit" variant="primary" size="sm">
                Create Assessment Draft
              </Button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Assessments ({assessments.length})
              </h3>
              {assessments.map((a) => (
                <div key={a.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#192448]">{a.title}</span>
                    <StatusTag label={`v${a.version} · ${a.status}`} tone="lavender" />
                  </div>
                  <div className="text-xs text-[#737B91] mt-1">
                    {a.category} · Passing {a.passingScorePercent}% · {a.questionIds.length} questions
                  </div>
                  <div className="flex gap-2 mt-2">
                    {a.status === 'draft' && <Button variant="primary" size="sm" onClick={() => handleAssessmentStatus(a.id, 'published')}>Publish</Button>}
                    {a.status !== 'archived' && <Button variant="secondary" size="sm" onClick={() => handleAssessmentStatus(a.id, 'archived')}>Archive</Button>}
                  </div>
                </div>
              ))}
            </section>

            <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#192448]">
                Question Bank ({questions.length})
              </h3>
              {questions.map((q) => (
                <div key={q.id} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#3B63F5]">{q.domain}</span>
                    <StatusTag label={q.difficulty} tone="info" />
                  </div>
                  <div className="text-xs font-medium text-[#192448]">{q.prompt}</div>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
