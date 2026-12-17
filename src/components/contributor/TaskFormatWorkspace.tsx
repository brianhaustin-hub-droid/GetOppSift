import React, { useState } from 'react';
import {
  Calculator,
  Code2,
  FileText,
  Image as ImageIcon,
  Languages,
  Plus,
  Scale,
  Tag,
  Trash2,
  Video,
  Volume2,
} from 'lucide-react';
import { Task } from '../../types/contributorPlatform';

interface Marker {
  id: string;
  xPercent: number;
  yPercent: number;
  label: string;
}

interface TimeCue {
  id: string;
  timestamp: string;
  note: string;
}

export function TaskFormatWorkspace({
  task,
  response,
  onChange,
}: {
  task: Task;
  response: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const [markerLabel, setMarkerLabel] = useState('Target Region');
  const [cueTimestamp, setCueTimestamp] = useState('00:05');
  const [cueNote, setCueNote] = useState('');

  const updateField = (key: string, value: unknown) => {
    onChange({ ...response, [key]: value });
  };

  const payload = task.payload || {};

  // Format A: AI Response Ranking
  if (task.format === 'ai_response_ranking') {
    const candidates =
      (payload.responses as Array<{ id: string; label: string; text: string }>) || [];
    const rankings = (response.rankings as Record<string, number>) || {};

    return (
      <div className="space-y-5">
        {Boolean(payload.prompt) && (
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
            <div className="text-xs font-semibold text-[#7143EC]">User Prompt</div>
            <p className="text-sm text-[#192448]">{String(payload.prompt)}</p>
          </div>
        )}

        <div className="space-y-3">
          {candidates.map((cand) => (
            <div
              key={cand.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#3B63F5]">{cand.label}</span>
                <label className="inline-flex items-center gap-2 text-xs text-[#192448]">
                  <span>Rank (1 = Best)</span>
                  <select
                    value={rankings[cand.id] || ''}
                    onChange={(e) =>
                      updateField('rankings', {
                        ...rankings,
                        [cand.id]: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-[#ECECF5] bg-[#F8F8FF] px-2.5 py-1 text-xs"
                  >
                    <option value="">Select</option>
                    {candidates.map((_, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        #{idx + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="text-sm text-[#192448] leading-relaxed">{cand.text}</p>
            </div>
          ))}
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#192448]">Ranking Justification</span>
          <textarea
            rows={4}
            value={(response.justification as string) || ''}
            onChange={(e) => updateField('justification', e.target.value)}
            placeholder="Explain why the top-ranked response outperformed alternatives..."
            className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
          />
        </label>
      </div>
    );
  }

  // Format B: Response Comparison
  if (task.format === 'response_comparison') {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#3B63F5]">
              <Scale className="w-3.5 h-3.5" />
              Response A
            </div>
            <p className="text-sm text-[#192448]">{String(payload.responseA || '')}</p>
          </div>
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#7143EC]">
              <Scale className="w-3.5 h-3.5" />
              Response B
            </div>
            <p className="text-sm text-[#192448]">{String(payload.responseB || '')}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {['Response A is much better', 'Response A is slightly better', 'Tie', 'Response B is slightly better', 'Response B is much better'].map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => updateField('preference', opt)}
              className={`px-3 py-2 rounded-xl text-xs font-medium border ${
                response.preference === opt
                  ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                  : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        <textarea
          rows={4}
          value={(response.rationale as string) || ''}
          onChange={(e) => updateField('rationale', e.target.value)}
          placeholder="Document factual accuracy, instruction following, and style comparisons..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format C: AI Response Evaluation
  if (task.format === 'ai_response_evaluation') {
    const dims = ['Factual Accuracy', 'Instruction Adherence', 'Safety & Tone', 'Completeness'];
    const ratings = (response.ratings as Record<string, string>) || {};
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
          <div className="text-xs font-semibold text-[#7143EC]">Model Output to Evaluate</div>
          <p className="text-sm text-[#192448]">{String(payload.responseText || '')}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {dims.map((d) => (
            <label key={d} className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3 space-y-1.5">
              <span className="text-xs font-semibold text-[#192448]">{d}</span>
              <select
                value={ratings[d] || ''}
                onChange={(e) =>
                  updateField('ratings', { ...ratings, [d]: e.target.value })
                }
                className="w-full rounded-lg border border-[#ECECF5] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Select score...</option>
                <option value="5_excellent">5 - Excellent</option>
                <option value="4_good">4 - Good</option>
                <option value="3_acceptable">3 - Acceptable</option>
                <option value="2_minor_issues">2 - Minor issues</option>
                <option value="1_major_defects">1 - Major defects</option>
              </select>
            </label>
          ))}
        </div>
        <textarea
          rows={4}
          value={(response.evaluationNotes as string) || ''}
          onChange={(e) => updateField('evaluationNotes', e.target.value)}
          placeholder="Provide rubric-based evaluation comments..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format D: Fact Checking
  if (task.format === 'fact_checking') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
          <div className="text-xs font-semibold text-[#7143EC]">Claim Under Verification</div>
          <p className="text-sm text-[#192448]">{String(payload.claim || '')}</p>
        </div>
        <select
          value={(response.verdict as string) || ''}
          onChange={(e) => updateField('verdict', e.target.value)}
          className="w-full sm:w-72 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
        >
          <option value="">Select verification verdict...</option>
          <option value="supported">Supported by primary sources</option>
          <option value="partially_accurate">Partially accurate / missing context</option>
          <option value="unsupported">Unsupported / unverified</option>
          <option value="inaccurate">Factually inaccurate</option>
        </select>
        <input
          type="url"
          value={(response.sourceUrl as string) || ''}
          onChange={(e) => updateField('sourceUrl', e.target.value)}
          placeholder="Authoritative citation URL (https://...)"
          className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448]"
        />
        <textarea
          rows={4}
          value={(response.factNotes as string) || ''}
          onChange={(e) => updateField('factNotes', e.target.value)}
          placeholder="Document exact verification evidence and corrections..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format E & F: Prompt Creation / Prompt Improvement
  if (task.format === 'prompt_creation' || task.format === 'prompt_improvement') {
    return (
      <div className="space-y-4">
        {task.format === 'prompt_improvement' && Boolean(payload.originalPrompt) && (
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
            <div className="text-xs font-semibold text-[#737B91]">Original Prompt</div>
            <p className="text-sm text-[#192448]">{String(payload.originalPrompt)}</p>
          </div>
        )}
        <textarea
          rows={5}
          value={(response.promptText as string) || ''}
          onChange={(e) => updateField('promptText', e.target.value)}
          placeholder={
            task.format === 'prompt_creation'
              ? 'Author your challenging, realistic prompt with explicit constraints...'
              : 'Write your improved, unambiguous version of the prompt...'
          }
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
        <textarea
          rows={3}
          value={(response.expectedCriteria as string) || ''}
          onChange={(e) => updateField('expectedCriteria', e.target.value)}
          placeholder="List expected rubric checks or failure modes this prompt tests..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format G & H: Written Response Generation / Editing & Rewriting
  if (task.format === 'written_response_generation' || task.format === 'editing_rewriting') {
    return (
      <div className="space-y-4">
        {Boolean(payload.sourceText) && (
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7143EC]">
              <FileText className="w-3.5 h-3.5" />
              Source Brief / Text
            </div>
            <p className="text-sm text-[#192448]">{String(payload.sourceText)}</p>
          </div>
        )}
        <textarea
          rows={7}
          value={(response.writtenOutput as string) || ''}
          onChange={(e) => updateField('writtenOutput', e.target.value)}
          placeholder="Author or edit the target response..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 text-sm text-[#192448]"
        />
        <textarea
          rows={3}
          value={(response.editorialNotes as string) || ''}
          onChange={(e) => updateField('editorialNotes', e.target.value)}
          placeholder="Editorial or structural notes..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format I: Coding Evaluation (strictly static — zero execution)
  if (task.format === 'coding_evaluation') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/25 px-4 py-3 flex items-center justify-between gap-2 text-xs text-[#192448]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Code2 className="w-4 h-4 text-[#7143EC]" />
            Static Code Inspection Workspace
          </span>
          <span className="text-[#737B91]">Frontend execution disabled by security policy</span>
        </div>

        {Boolean(payload.taskBrief) && (
          <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-3.5 text-xs text-[#192448]">
            <span className="font-semibold">Requirement: </span>
            {String(payload.taskBrief)}
          </div>
        )}

        {Boolean(payload.candidateCode) && (
          <pre className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 font-mono-data text-xs text-[#192448] overflow-x-auto">
            {String(payload.candidateCode)}
          </pre>
        )}

        <textarea
          rows={7}
          spellCheck={false}
          value={(response.proposedPatch as string) ?? (payload.candidateCode as string) ?? ''}
          onChange={(e) => updateField('proposedPatch', e.target.value)}
          placeholder="Author corrected implementation..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 font-mono-data text-xs text-[#192448]"
        />

        <textarea
          rows={3}
          value={(response.defectSummary as string) || ''}
          onChange={(e) => updateField('defectSummary', e.target.value)}
          placeholder="Summarize edge cases, security issues, and complexity considerations..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format J: Mathematics Evaluation
  if (task.format === 'mathematics_evaluation') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5]">
            <Calculator className="w-3.5 h-3.5" />
            Mathematical Derivation Under Review
          </div>
          <p className="text-sm font-mono-data text-[#192448]">
            {String(payload.derivation || 'Inspect each symbolic step for validity.')}
          </p>
        </div>
        <input
          type="text"
          value={(response.firstInvalidStep as string) || ''}
          onChange={(e) => updateField('firstInvalidStep', e.target.value)}
          placeholder="First invalid step (or 'All steps valid')"
          className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3.5 py-2.5 text-sm text-[#192448]"
        />
        <textarea
          rows={5}
          value={(response.correctedDerivation as string) || ''}
          onChange={(e) => updateField('correctedDerivation', e.target.value)}
          placeholder="Provide step-by-step verification and corrected proof..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm font-mono-data text-[#192448]"
        />
      </div>
    );
  }

  // Format K: Image Annotation (interactive region markers)
  if (task.format === 'image_annotation') {
    const markers = (response.markers as Marker[]) || [];
    const suggested = (payload.suggestedLabels as string[]) || ['Subject', 'UI Card', 'Text Region'];
    const imgSrc =
      (payload.imageSrc as string) || '/src/assets/images/hero_oppsift_platform_1797463156491.jpg';

    function handleCanvasClick(e: React.MouseEvent<HTMLDivElement>) {
      const rect = e.currentTarget.getBoundingClientRect();
      const xPercent = Math.round(((e.clientX - rect.left) / rect.width) * 100);
      const yPercent = Math.round(((e.clientY - rect.top) / rect.height) * 100);
      const next: Marker = {
        id: `mk-${Date.now().toString(36)}`,
        xPercent,
        yPercent,
        label: markerLabel.trim() || 'Region',
      };
      updateField('markers', [...markers, next]);
    }

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5]">
            <ImageIcon className="w-4 h-4" />
            Click image to place annotation markers
          </div>
          <div className="flex items-center gap-2">
            <select
              value={markerLabel}
              onChange={(e) => setMarkerLabel(e.target.value)}
              className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-1.5 text-xs text-[#192448]"
            >
              {suggested.map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          onClick={handleCanvasClick}
          className="relative rounded-2xl overflow-hidden border border-[#ECECF5] bg-[#F8F8FF] cursor-crosshair select-none"
        >
          <img
            src={imgSrc}
            alt="Annotation visual"
            className="w-full max-h-[360px] object-cover pointer-events-none"
          />
          {markers.map((m, idx) => (
            <div
              key={m.id}
              style={{ left: `${m.xPercent}%`, top: `${m.yPercent}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full bg-[#3B63F5] text-white text-[11px] font-semibold px-2 py-0.5 shadow"
            >
              <span>#{idx + 1}</span>
              <span>{m.label}</span>
            </div>
          ))}
        </div>

        {markers.length > 0 && (
          <div className="space-y-2">
            {markers.map((m, idx) => (
              <div
                key={m.id}
                className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3.5 py-2 flex items-center justify-between text-xs"
              >
                <span className="font-mono-data text-[#192448]">
                  #{idx + 1} · {m.label} ({m.xPercent}%, {m.yPercent}%)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateField(
                      'markers',
                      markers.filter((item) => item.id !== m.id),
                    )
                  }
                  className="text-rose-600 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          rows={3}
          value={(response.annotationNotes as string) || ''}
          onChange={(e) => updateField('annotationNotes', e.target.value)}
          placeholder="Describe annotated regions and edge cases..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format L: Image Comparison
  if (task.format === 'image_comparison') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-3 space-y-2">
            <div className="text-xs font-bold text-[#3B63F5]">Visual Candidate A</div>
            <img
              src={String(payload.imageA || '/src/assets/images/hero_oppsift_platform_1797463156491.jpg')}
              alt="Candidate A"
              className="w-full h-44 object-cover rounded-xl"
            />
          </div>
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-3 space-y-2">
            <div className="text-xs font-bold text-[#7143EC]">Visual Candidate B</div>
            <img
              src={String(payload.imageB || '/src/assets/images/team_collaboration_1797463175058.jpg')}
              alt="Candidate B"
              className="w-full h-44 object-cover rounded-xl"
            />
          </div>
        </div>
        <select
          value={(response.selectedImage as string) || ''}
          onChange={(e) => updateField('selectedImage', e.target.value)}
          className="w-full sm:w-64 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm"
        >
          <option value="">Select preferred visual...</option>
          <option value="image_a">Candidate A</option>
          <option value="image_b">Candidate B</option>
          <option value="tie">Tie / Equal quality</option>
        </select>
        <textarea
          rows={3}
          value={(response.visualCritique as string) || ''}
          onChange={(e) => updateField('visualCritique', e.target.value)}
          placeholder="Critique prompt alignment, artifacts, and composition..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format M: Audio Transcription & Evaluation
  if (task.format === 'audio_transcription_evaluation') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7143EC]">
            <Volume2 className="w-4 h-4" />
            Audio Clip Review
          </div>
          {payload.audioUrl ? (
            <audio controls src={String(payload.audioUrl)} className="w-full" />
          ) : (
            <p className="text-xs text-[#737B91]">
              Audio stream attached upon active production assignment.
            </p>
          )}
        </div>
        <textarea
          rows={5}
          value={(response.correctedTranscript as string) ?? (payload.draftTranscript as string) ?? ''}
          onChange={(e) => updateField('correctedTranscript', e.target.value)}
          placeholder="Verify and edit verbatim transcription with speaker labels..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format N: Video Annotation
  if (task.format === 'video_annotation') {
    const cues = (response.cues as TimeCue[]) || [];
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5]">
            <Video className="w-4 h-4" />
            Video Segment Inspection
          </div>
          {payload.videoUrl ? (
            <video controls src={String(payload.videoUrl)} className="w-full rounded-xl max-h-64" />
          ) : (
            <p className="text-xs text-[#737B91]">
              Video playback container ready for timestamped event tagging.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={cueTimestamp}
            onChange={(e) => setCueTimestamp(e.target.value)}
            placeholder="MM:SS"
            className="w-24 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs font-mono-data"
          />
          <input
            type="text"
            value={cueNote}
            onChange={(e) => setCueNote(e.target.value)}
            placeholder="Describe observed event or defect..."
            className="flex-1 min-w-[200px] rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!cueNote.trim()) return;
              updateField('cues', [
                ...cues,
                { id: `cue-${Date.now()}`, timestamp: cueTimestamp, note: cueNote.trim() },
              ]);
              setCueNote('');
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-[#F0EBFF] text-[#7143EC] px-3 py-2 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Timestamp Cue
          </button>
        </div>

        {cues.map((c) => (
          <div
            key={c.id}
            className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-3.5 py-2 flex items-center justify-between text-xs"
          >
            <span>
              <strong className="font-mono-data text-[#3B63F5]">{c.timestamp}</strong> — {c.note}
            </span>
            <button
              type="button"
              onClick={() =>
                updateField(
                  'cues',
                  cues.filter((item) => item.id !== c.id),
                )
              }
              className="text-rose-600"
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    );
  }

  // Format O: Translation and Localization
  if (task.format === 'translation_localization') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7143EC]">
            <Languages className="w-4 h-4" />
            Source Content ({String(payload.sourceLocale || 'en-US')})
          </div>
          <p className="text-sm text-[#192448]">{String(payload.sourceText || '')}</p>
        </div>
        <textarea
          rows={5}
          value={(response.translatedText as string) || ''}
          onChange={(e) => updateField('translatedText', e.target.value)}
          placeholder="Provide idiomatic, culturally accurate localization..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
        <textarea
          rows={2}
          value={(response.localizationNotes as string) || ''}
          onChange={(e) => updateField('localizationNotes', e.target.value)}
          placeholder="Register or terminology notes..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format P: Classification & Structured Data Annotation
  if (task.format === 'classification_structured_annotation') {
    const tags = (response.selectedTags as string[]) || [];
    const options =
      (payload.taxonomyOptions as string[]) || [
        'Factual Query',
        'Coding / Technical',
        'Policy Sensitive',
        'Multilingual',
      ];
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5]">
            <Tag className="w-3.5 h-3.5" />
            Item to Classify
          </div>
          <p className="text-sm text-[#192448]">{String(payload.itemText || '')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {options.map((opt) => {
            const active = tags.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  updateField(
                    'selectedTags',
                    active ? tags.filter((t) => t !== opt) : [...tags, opt],
                  )
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                  active
                    ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                    : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        <textarea
          rows={3}
          value={(response.structuredNotes as string) || ''}
          onChange={(e) => updateField('structuredNotes', e.target.value)}
          placeholder="Structured attributes or ambiguity notes..."
          className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
        />
      </div>
    );
  }

  // Format Q (and fallback): Specialist Professional Evaluation
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-1">
        <div className="text-xs font-semibold text-[#7143EC]">
          Specialist Evaluation Case
        </div>
        <p className="text-sm text-[#192448]">
          {String(payload.caseBrief || 'Provide rigorous domain-expert evaluation below.')}
        </p>
      </div>
      <textarea
        rows={6}
        value={(response.specialistEvaluation as string) || ''}
        onChange={(e) => updateField('specialistEvaluation', e.target.value)}
        placeholder="Document specialist analysis, standards referenced, and final verdict..."
        className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
      />
      <textarea
        rows={3}
        value={(response.citations as string) || ''}
        onChange={(e) => updateField('citations', e.target.value)}
        placeholder="Supporting standards, citations, or statutory/clinical references..."
        className="w-full rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-3.5 text-sm text-[#192448]"
      />
    </div>
  );
}
