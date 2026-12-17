import { CompensationModel, ExperienceLevel } from '../types/opportunity';

export function formatCompensationRange(
  min: number | null,
  max: number | null,
  currency: string,
  model: CompensationModel,
): string {
  if (min === null && max === null) {
    return 'Disclosed prior to assignment acceptance';
  }

  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 0,
  });

  const unit = model === 'hourly' ? '/hr' : '/task';
  if (min !== null && max !== null && min !== max) {
    return `${formatter.format(min)} – ${formatter.format(max)} ${unit}`;
  }
  const value = min ?? max ?? 0;
  return `${formatter.format(value)} ${unit}`;
}

export function formatInternationalDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatExperienceLevel(level: ExperienceLevel): string {
  switch (level) {
    case 'entry':
      return 'Foundational';
    case 'intermediate':
      return 'Intermediate';
    case 'senior':
      return 'Senior';
    case 'specialist':
      return 'Domain Specialist';
  }
}

export function formatCompensationModel(model: CompensationModel): string {
  return model === 'hourly' ? 'Hourly' : 'Task-based';
}
