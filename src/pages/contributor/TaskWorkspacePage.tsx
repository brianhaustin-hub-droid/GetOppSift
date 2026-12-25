import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Paperclip,
  Save,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../../components/buttons/Button';
import { StatusTag } from '../../components/contributor/StatusTag';
import { TaskFormatWorkspace } from '../../components/contributor/TaskFormatWorkspace';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { TASK_FORMAT_LABELS } from '../../data/contributorConstants';
import { useContributorSession } from '../../hooks/useContributorSession';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { platformApiFetch } from '../../services/platformApi';
import { Task, TaskAssignment, TaskSubmission } from '../../types/contributorPlatform';

interface TaskFileRecord {
  id: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
}

export function TaskWorkspacePage() {
  const { taskId = '' } = useParams();
  const navigate = useNavigate();
  const { adapter } = useContributorSession();
  const { sessionToken } = usePlatformSession();

  const [loading, setLoading] = useState(true);
  const [task, setTask] = useState<Task | null>(null);
  const [assignment, setAssignment] = useState<TaskAssignment | null>(null);
  const [submission, setSubmission] = useState<TaskSubmission | null>(null);
  const [responsePayload, setResponsePayload] = useState<Record<string, unknown>>({});
  const [files, setFiles] = useState<TaskFileRecord[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'work' | 'instructions' | 'summary'>('work');
  const [saveLabel, setSaveLabel] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canUseFiles = !adapter.isPreviewSession && Boolean(sessionToken) && Boolean(taskId);

  const loadTaskFiles = useCallback(async () => {
    if (!canUseFiles) return;
    setFilesLoading(true);
    const res = await platformApiFetch<{ files: TaskFileRecord[] }>(
      `/api/v1/contributor/tasks/${taskId}/files`,
      { token: sessionToken },
    );
    setFilesLoading(false);
    if (res.ok && res.data) setFiles(res.data.files || []);
  }, [canUseFiles, sessionToken, taskId]);

  useEffect(() => {
    if (canUseFiles) void loadTaskFiles();
  }, [canUseFiles, loadTaskFiles]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [tRes, subRes] = await Promise.all([
          adapter.tasks.getTask(taskId),
          adapter.submissions.listSubmissions(),
        ]);
        if (cancelled) return;
        setTask(tRes.data?.task || null);
        setAssignment(tRes.data?.assignment || null);
        const existingSub = (subRes.data || []).find((s) => s.taskId === taskId) || null;
        setSubmission(existingSub);
        if (existingSub?.responsePayload) {
          setResponsePayload(existingSub.responsePayload);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to open task workspace.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter, taskId]);

  const assignmentStatus = assignment?.status || 'available';
  const isAccepted = ['accepted', 'in_progress', 'revision_required'].includes(assignmentStatus);
  const isEditable =
    isAccepted &&
    (!submission || ['draft', 'revision_required'].includes(submission.status));

  async function handleAcceptTask() {
    if (!task) return;
    setAccepting(true);
    setError(null);
    const res = await adapter.tasks.acceptTask(task.id);
    setAccepting(false);
    if (res.ok && res.data) {
      setAssignment(res.data);
    } else {
      setError(res.error?.message || 'Unable to accept task.');
    }
  }

  async function handleUploadFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !task) return;
    if (!canUseFiles) {
      setError('File uploads require a signed-in production account.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Files must be 10 MB or smaller.');
      return;
    }
    setUploadingFile(true);
    setError(null);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Unable to read the selected file.'));
      reader.readAsDataURL(file);
    }).catch((err: Error) => {
      setError(err.message);
      return '';
    });
    if (!dataUrl) {
      setUploadingFile(false);
      return;
    }
    const dataBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const res = await platformApiFetch(
      `/api/v1/contributor/tasks/${task.id}/files`,
      {
        method: 'POST',
        token: sessionToken,
        body: {
          filename: file.name,
          contentType: file.type || 'application/octet-stream',
          dataBase64,
        },
      },
    );
    setUploadingFile(false);
    if (res.ok) {
      await loadTaskFiles();
    } else {
      setError(res.error?.message || 'Unable to upload deliverable file.');
    }
  }

  async function handleDownloadFile(fileId: string) {
    const res = await platformApiFetch<{ url: string }>(`/api/v1/files/${fileId}/download`, {
      token: sessionToken,
    });
    if (res.ok && res.data?.url) {
      window.open(res.data.url, '_blank', 'noopener,noreferrer');
    } else {
      setError(res.error?.message || 'Unable to generate download link.');
    }
  }

  const handleSaveDraft = useCallback(async () => {
    if (!task) return;
    setError(null);
    const res = await adapter.submissions.saveTaskDraft(task.id, responsePayload);
    if (res.ok && res.data) {
      setSubmission(res.data);
      setSaveLabel(
        `Draft saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      );
    } else {
      setError(res.error?.message || 'Unable to save draft.');
    }
  }, [adapter, task, responsePayload]);

  async function handleSubmitTask() {
    if (!task) return;
    setSubmitting(true);
    setError(null);
    const res = await adapter.submissions.submitTask(task.id, responsePayload);
    setSubmitting(false);
    setConfirmOpen(false);
    if (!res.ok) {
      setError(res.error?.message || 'Submission requires a connected backend service.');
      return;
    }
    navigate('/contributor/submissions');
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8FF] flex items-center justify-center p-6">
        <LoadingState label="Preparing task workspace..." />
      </div>
    );
  }

  if (!task) {
    return (
      <div className="min-h-screen bg-[#F8F8FF] flex items-center justify-center p-6">
        <div className="rounded-3xl bg-white border border-[#ECECF5] p-8 max-w-md text-center space-y-4">
          <AlertCircle className="w-8 h-8 text-[#7143EC] mx-auto" />
          <h2 className="font-display text-xl font-bold text-[#192448]">
            Task workspace unavailable
          </h2>
          <p className="text-sm text-[#737B91]">
            This task ID is not assigned in your current session.
          </p>
          <LinkButton to="/contributor/tasks" variant="secondary" size="sm">
            Return to Task Queue
          </LinkButton>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F8FF] text-[#192448] flex flex-col">
      {/* Top Action Bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-[#ECECF5] px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/contributor/tasks"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#737B91] hover:text-[#192448]"
            >
              <ArrowLeft className="w-4 h-4" />
              Tasks
            </Link>
            <span className="text-[#ECECF5]">/</span>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-[#192448] truncate">
                {task.title}
              </h1>
              <div className="text-[11px] text-[#737B91]">
                {TASK_FORMAT_LABELS[task.format]} · {task.projectTitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {saveLabel && (
              <span className="inline text-xs text-[#737B91]">{saveLabel}</span>
            )}
            {assignmentStatus === 'available' && (
              <Button variant="primary" size="sm" onClick={handleAcceptTask} disabled={accepting}>
                {accepting ? 'Accepting...' : 'Accept Task'}
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={handleSaveDraft} disabled={!isEditable}>
              <Save className="w-3.5 h-3.5" />
              Save Draft
            </Button>
            <Button variant="primary" size="sm" onClick={() => setConfirmOpen(true)} disabled={!isEditable || submitting}>
              <Send className="w-3.5 h-3.5" />
              Submit Task
            </Button>
          </div>
        </div>

        {/* Mobile Panel Switcher */}
        <div className="lg:hidden flex items-center gap-2 mt-3 pt-2 border-t border-[#ECECF5]">
          {(
            [
              ['work', 'Workspace'],
              ['instructions', 'Instructions'],
              ['summary', 'Checklist'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMobilePanel(key)}
              className={`flex-1 py-1.5 rounded-xl text-xs font-semibold border ${
                mobilePanel === key
                  ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                  : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* 3-Panel Desktop Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {submission?.reviewerFeedback && (
          <div className={`lg:col-span-12 rounded-2xl border p-4 text-sm ${
            submission.status === 'revision_required'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : submission.status === 'approved'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-[#F8F8FF] border-[#ECECF5] text-[#192448]'
          }`}>
            <div className="font-semibold mb-1">
              Review feedback · {submission.status.replace(/_/g, ' ')}
            </div>
            <p>{submission.reviewerFeedback}</p>
          </div>
        )}
        {/* Left Instructions & Criteria Panel */}
        <aside
          className={`lg:col-span-3 space-y-4 ${
            mobilePanel === 'instructions' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#192448]">
                Instructions
              </h2>
              {task.isPracticeExercise && (
                <StatusTag label="Practice" tone="lavender" />
              )}
            </div>
            <ul className="space-y-2 text-xs text-[#4C5570]">
              {task.instructions.map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#3B63F5] shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <div className="pt-3 border-t border-[#ECECF5] space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#192448]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#7143EC]" />
                Quality Criteria
              </div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-[#737B91]">
                {task.qualityCriteria.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </aside>

        {/* Center Work Surface */}
        <section
          className={`lg:col-span-6 space-y-4 ${
            mobilePanel === 'work' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="rounded-3xl bg-white border border-[#ECECF5] p-5 sm:p-6">
            <TaskFormatWorkspace
              task={task}
              response={responsePayload}
              onChange={setResponsePayload}
            />
          </div>
          {canUseFiles && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#192448]">
                  <Paperclip className="w-4 h-4 text-[#7143EC]" />
                  Deliverable Files
                </div>
                <label
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                    isEditable && !uploadingFile
                      ? 'bg-[#4055F5] text-white cursor-pointer'
                      : 'bg-[#ECECF5] text-[#737B91] cursor-not-allowed'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingFile ? 'Uploading...' : 'Upload File'}
                  <input
                    type="file"
                    className="sr-only"
                    disabled={!isEditable || uploadingFile}
                    onChange={handleUploadFile}
                    accept=".txt,.csv,.json,.jsonl,.pdf,.doc,.docx,.xlsx,.png,.jpg,.jpeg,.zip"
                  />
                </label>
              </div>
              <p className="text-xs text-[#737B91]">
                Files are stored privately and attached to your submission when you submit. Maximum size: 10 MB.
              </p>
              {filesLoading ? (
                <div className="text-xs text-[#737B91]">Loading files...</div>
              ) : files.length === 0 ? (
                <div className="text-xs text-[#737B91]">No deliverable files uploaded yet.</div>
              ) : (
                <ul className="space-y-1.5">
                  {files.map((file) => (
                    <li
                      key={file.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3 py-2 text-xs"
                    >
                      <span className="truncate text-[#192448]">{file.originalFilename}</span>
                      <button
                        type="button"
                        className="shrink-0 font-semibold text-[#3B63F5] hover:underline"
                        onClick={() => handleDownloadFile(file.id)}
                      >
                        Download
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">
              {error}
            </div>
          )}
        </section>

        {/* Right Summary & Checklist Panel */}
        <aside
          className={`lg:col-span-3 space-y-4 ${
            mobilePanel === 'summary' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-[#192448]">
              Submission Summary
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#737B91]">Assignment Status</span>
                <StatusTag
                  label={(assignment?.status || 'available').replace(/_/g, ' ')}
                  tone="info"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#737B91]">Submission Status</span>
                <StatusTag
                  label={submission ? submission.status.replace(/_/g, ' ') : 'not started'}
                  tone={submission?.status === 'approved' ? 'success' : submission?.status === 'revision_required' ? 'danger' : 'lavender'}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#737B91]">Fields Populated</span>
                <span className="font-mono-data font-semibold text-[#192448]">
                  {Object.keys(responsePayload).length}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#ECECF5] space-y-2">
              <div className="text-xs font-bold text-[#192448]">Expectations</div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-[#737B91]">
                {task.submissionExpectations.map((exp, i) => (
                  <li key={i}>{exp}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 text-[11px] text-[#737B91]">
              {assignmentStatus === 'available'
                ? 'Accept this task before saving or submitting work.'
                : !isEditable
                  ? 'This submission is awaiting review or already approved and is read-only.'
                  : 'Submitting records your work as awaiting review. Approval and compensation eligibility require reviewer sign-off.'}
            </div>
          </div>
        </aside>
      </main>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#192448]/30 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-7 max-w-md w-full space-y-4 shadow-xl">
            <h3 className="font-display text-xl font-bold text-[#192448]">
              Submit Task for Review?
            </h3>
            <p className="text-sm text-[#737B91] leading-relaxed">
              Once submitted, your deliverable enters the review queue. Tasks are never auto-approved on submit.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSubmitTask}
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
