import React from 'react';
import { Check } from 'lucide-react';

export interface StepperStage {
  number: number;
  label: string;
}

export const VERIFICATION_STAGES: StepperStage[] = [
  { number: 1, label: 'Choose document' },
  { number: 2, label: 'Capture' },
  { number: 3, label: 'Confirm details' },
  { number: 4, label: 'Submit' },
];

export function VerificationStepper({
  activeStage,
}: {
  activeStage: 1 | 2 | 3 | 4;
}) {
  return (
    <nav
      aria-label="Identity verification progress"
      className="flex items-center gap-2 sm:gap-4 overflow-x-auto pb-1"
    >
      {VERIFICATION_STAGES.map((stage, idx) => {
        const isDone = stage.number < activeStage;
        const isCurrent = stage.number === activeStage;
        return (
          <React.Fragment key={stage.number}>
            <div className="inline-flex items-center gap-2 shrink-0">
              <span
                className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-bold transition-colors ${
                  isCurrent
                    ? 'oppsift-primary-gradient text-white'
                    : isDone
                      ? 'bg-[#F0EBFF] text-[#7143EC] border border-[#7143EC]/30'
                      : 'bg-white text-[#737B91] border border-[#ECECF5]'
                }`}
              >
                {isDone ? <Check className="w-3.5 h-3.5" /> : stage.number}
              </span>
              <span
                className={`text-xs sm:text-sm font-medium whitespace-nowrap ${
                  isCurrent
                    ? 'text-[#192448] font-semibold'
                    : isDone
                      ? 'text-[#192448]'
                      : 'text-[#737B91]'
                }`}
              >
                {stage.label}
              </span>
            </div>
            {idx < VERIFICATION_STAGES.length - 1 && (
              <span
                aria-hidden="true"
                className={`h-px flex-1 min-w-5 max-w-20 ${
                  stage.number < activeStage ? 'bg-[#7143EC]/45' : 'bg-[#ECECF5]'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export function VerificationProgressRing({
  completed,
  total,
}: {
  completed: number;
  total: number;
}) {
  const safeTotal = Math.max(1, total);
  const clamped = Math.max(0, Math.min(completed, safeTotal));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / safeTotal) * circumference;

  return (
    <div
      className="relative w-16 h-16 shrink-0 inline-flex items-center justify-center"
      aria-label={`${clamped} of ${safeTotal} verification checks completed`}
    >
      <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="#ECECF5"
          strokeWidth="6"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="#7143EC"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-300"
        />
      </svg>
      <span className="absolute text-sm font-bold text-[#7143EC] font-display">
        {clamped}/{safeTotal}
      </span>
    </div>
  );
}
