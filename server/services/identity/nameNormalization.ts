// Name normalization and tolerant comparison for identity verification.

export function normalizeName(input: string): string {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitNameParts(input: string): string[] {
  return normalizeName(input).split(' ').filter(Boolean);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

export interface NameComparisonResult {
  match: boolean;
  score: number; // 0..1
  normalizedA: string;
  normalizedB: string;
  reason: string;
}

export function compareNames(a: string, b: string): NameComparisonResult {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return { match: false, score: 0, normalizedA: na, normalizedB: nb, reason: 'empty_name' };
  if (na === nb) return { match: true, score: 1, normalizedA: na, normalizedB: nb, reason: 'exact_match' };

  const pa = splitNameParts(a);
  const pb = splitNameParts(b);
  // Token-set overlap (handles ordering, multiple given names, double surnames)
  const setA = new Set(pa);
  const setB = new Set(pb);
  let overlap = 0;
  for (const t of setA) if (setB.has(t)) overlap++;
  const union = new Set([...setA, ...setB]).size;
  const jaccard = union === 0 ? 0 : overlap / union;

  // Levenshtein similarity on full normalized strings (handles accents/transliteration/OCR)
  const maxLen = Math.max(na.length, nb.length);
  const dist = levenshtein(na, nb);
  const sim = maxLen === 0 ? 1 : 1 - dist / maxLen;

  const score = Math.max(jaccard, sim);
  // Tolerant threshold: accept if score high enough
  const match = score >= 0.82;
  const reason = match ? 'tolerant_match' : 'mismatch';
  return { match, score: Number(score.toFixed(4)), normalizedA: na, normalizedB: nb, reason };
}
