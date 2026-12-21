// Date parsing/validation for identity documents. Handles YYMMDD (MRZ) and ISO dates.

export interface ParsedDate {
  iso: string | null; // YYYY-MM-DD
  valid: boolean;
  ambiguity: 'none' | 'century_unknown';
}

export function parseMrzDate(yyMMdd: string, pivotYear?: number): ParsedDate {
  const s = String(yyMMdd || '').trim();
  if (!/^\d{6}$/.test(s)) return { iso: null, valid: false, ambiguity: 'none' };
  const yy = Number(s.slice(0, 2));
  const mm = Number(s.slice(2, 4));
  const dd = Number(s.slice(4, 6));
  if (mm < 1 || mm > 12) return { iso: null, valid: false, ambiguity: 'none' };
  if (dd < 1 || dd > 31) return { iso: null, valid: false, ambiguity: 'none' };
  const pivot = pivotYear ?? 50; // years < pivot treated as 2000s for DOB? We'll handle separately
  let fullYear: number;
  let ambiguity: 'none' | 'century_unknown' = 'none';
  // For DOB, years in future are likely 1900s; for expiry, future are 2000s. Caller can pass pivot.
  if (yy < pivot) fullYear = 2000 + yy; else fullYear = 1900 + yy;
  // Validate day per month
  const daysInMonth = new Date(fullYear, mm, 0).getDate();
  if (dd > daysInMonth) return { iso: null, valid: false, ambiguity: 'none' };
  const iso = `${String(fullYear).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  return { iso, valid: true, ambiguity };
}

export function parseIsoDate(input: string): ParsedDate {
  const s = String(input || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { iso: null, valid: false, ambiguity: 'none' };
  const [y, m, d] = s.split('-').map(Number);
  if (m < 1 || m > 12) return { iso: null, valid: false, ambiguity: 'none' };
  if (d < 1 || d > 31) return { iso: null, valid: false, ambiguity: 'none' };
  const daysInMonth = new Date(y, m, 0).getDate();
  if (d > daysInMonth) return { iso: null, valid: false, ambiguity: 'none' };
  return { iso: s, valid: true, ambiguity: 'none' };
}

export function isExpired(isoDate: string | null, now: Date = new Date()): boolean {
  if (!isoDate) return false;
  const d = new Date(isoDate + 'T00:00:00Z');
  return d.getTime() < now.getTime();
}

export function ageYears(dobIso: string | null, now: Date = new Date()): number | null {
  if (!dobIso) return null;
  const d = new Date(dobIso + 'T00:00:00Z');
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

export function crossFieldDateConsistency(fields: { dob?: string | null; expiry?: string | null }): { consistent: boolean; issues: string[] } {
  const issues: string[] = [];
  if (fields.dob && fields.expiry) {
    const dob = new Date(fields.dob + 'T00:00:00Z');
    const exp = new Date(fields.expiry + 'T00:00:00Z');
    if (exp.getTime() <= dob.getTime()) issues.push('expiry_before_dob');
  }
  return { consistent: issues.length === 0, issues };
}
