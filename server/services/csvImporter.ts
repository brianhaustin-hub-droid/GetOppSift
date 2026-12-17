import { Opportunity } from '../../src/types/opportunity';

export interface CsvImportRowResult {
  rowNumber: number;
  slug: string;
  title: string;
  status: 'valid' | 'error';
  error?: string;
}

export interface CsvImportReport {
  totalRows: number;
  validCount: number;
  errorCount: number;
  importedSlugs: string[];
  rows: CsvImportRowResult[];
}

function sanitizeFormulaCell(value: string): string {
  const trimmed = value.trim();
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return trimmed.replace(/^[=+\-@\t\r]+/, '');
  }
  return trimmed;
}

function parseCsvLines(raw: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function parseAndValidateOpportunitiesCsv(
  csvText: string,
  options: {
    existingSlugs: Set<string>;
    publishImmediately: boolean;
  },
): { report: CsvImportReport; validOpportunities: Opportunity[] } {
  const parsedRows = parseCsvLines(csvText);
  if (parsedRows.length < 2) {
    return {
      report: {
        totalRows: 0,
        validCount: 0,
        errorCount: 1,
        importedSlugs: [],
        rows: [
          {
            rowNumber: 1,
            slug: '',
            title: '',
            status: 'error',
            error:
              'CSV must include a header row and at least one opportunity row (title,slug,category,compensationModel,rateMin,rateMax,currency,eligibleCountries,skills,description).',
          },
        ],
      },
      validOpportunities: [],
    };
  }

  const headers = parsedRows[0].map((h) => h.trim().toLowerCase());
  const indexOf = (name: string) => headers.indexOf(name.toLowerCase());

  const seenBatchSlugs = new Set<string>();
  const rowResults: CsvImportRowResult[] = [];
  const validOpportunities: Opportunity[] = [];

  for (let r = 1; r < parsedRows.length; r += 1) {
    const row = parsedRows[r];
    const read = (col: string) => sanitizeFormulaCell(row[indexOf(col)] || '');

    const title = read('title');
    const rawSlug =
      read('slug') ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    const category = read('category') || 'AI Response Evaluation';
    const compensationModelRaw = read('compensationmodel').toLowerCase();
    const compensationModel: Opportunity['compensationModel'] =
      compensationModelRaw === 'task_based' ? 'task_based' : 'hourly';
    const rateMinStr = read('ratemin');
    const rateMaxStr = read('ratemax');
    const currency = (read('currency') || 'USD').toUpperCase();
    const eligibleCountries = (read('eligiblecountries') || 'Global (Remote)')
      .split(/[|;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const requiredSkills = (read('skills') || '')
      .split(/[|;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const description =
      read('description') ||
      `${title} opportunity in ${category} requiring rubric-aligned human review.`;
    const experienceLevelRaw = read('experiencelevel').toLowerCase();
    const experienceLevel: Opportunity['experienceLevel'] =
      experienceLevelRaw === 'entry' ||
      experienceLevelRaw === 'senior' ||
      experienceLevelRaw === 'specialist'
        ? experienceLevelRaw
        : 'intermediate';

    if (title.length < 3 || title.length > 140) {
      rowResults.push({
        rowNumber: r + 1,
        slug: rawSlug,
        title,
        status: 'error',
        error: 'Title must be 3 to 140 characters.',
      });
      continue;
    }

    if (!SLUG_REGEX.test(rawSlug) || seenBatchSlugs.has(rawSlug) || options.existingSlugs.has(rawSlug)) {
      rowResults.push({
        rowNumber: r + 1,
        slug: rawSlug,
        title,
        status: 'error',
        error: 'Slug is invalid or duplicates an existing opportunity slug.',
      });
      continue;
    }

    const minNum = rateMinStr ? Number(rateMinStr) : null;
    const maxNum = rateMaxStr ? Number(rateMaxStr) : null;
    if (
      (minNum !== null && (Number.isNaN(minNum) || minNum < 0)) ||
      (maxNum !== null && (Number.isNaN(maxNum) || maxNum < 0))
    ) {
      rowResults.push({
        rowNumber: r + 1,
        slug: rawSlug,
        title,
        status: 'error',
        error: 'Compensation min/max rates must be valid non-negative numbers.',
      });
      continue;
    }

    seenBatchSlugs.add(rawSlug);
    const nowIso = new Date().toISOString();
    const opp: Opportunity = {
      id: `opp-${rawSlug}`,
      slug: rawSlug,
      title,
      category,
      expertiseAreas: [category],
      description,
      responsibilities: [
        'Follow structured project guidelines and quality rubrics.',
        'Submit clear annotations, evaluations, or domain reviews.',
      ],
      requiredSkills: requiredSkills.length > 0 ? requiredSkills : ['Rubric Evaluation'],
      qualifications: ['Demonstrated domain proficiency and rubric adherence'],
      experienceLevel,
      eligibleCountries,
      isRemote: true,
      compensationMin: minNum,
      compensationMax: maxNum,
      currency,
      compensationModel,
      projectDuration: read('duration') || null,
      timeCommitment: read('commitment') || 'Flexible project hours',
      applicationRequirements: [
        'Completed contributor profile',
        'Identity verification prior to live paid batches',
      ],
      assessmentRequirements: ['Role-aligned qualification assessment'],
      publicationStatus: options.publishImmediately ? 'published' : 'draft',
      publishedAt: nowIso,
      updatedAt: nowIso,
    };

    validOpportunities.push(opp);
    rowResults.push({
      rowNumber: r + 1,
      slug: rawSlug,
      title,
      status: 'valid',
    });
  }

  return {
    report: {
      totalRows: parsedRows.length - 1,
      validCount: validOpportunities.length,
      errorCount: rowResults.filter((r) => r.status === 'error').length,
      importedSlugs: validOpportunities.map((o) => o.slug),
      rows: rowResults,
    },
    validOpportunities,
  };
}
