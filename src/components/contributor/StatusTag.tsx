import React from 'react';

export type StatusTone =
  | 'neutral'
  | 'info'
  | 'lavender'
  | 'success'
  | 'warning'
  | 'danger';

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5]',
  info: 'bg-[#3B63F5]/10 text-[#3B63F5] border-[#3B63F5]/20',
  lavender: 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/20',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function StatusTag({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: StatusTone;
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}
