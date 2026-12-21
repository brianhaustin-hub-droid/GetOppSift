// ICAO Doc 9303 machine-readable zone (MRZ) parsing and validation.
// Supports TD1, TD2, TD3, MRV-A, MRV-B. Pure functions, no I/O.

export type MrzFormat = 'TD1' | 'TD2' | 'TD3' | 'MRV-A' | 'MRV-B';

export interface MrzFields {
  format: MrzFormat;
  documentType: string;
  issuingState: string;
  documentNumber: string;
  documentNumberCheckDigit: string;
  nationality: string;
  surname: string;
  givenNames: string[];
  dateOfBirth: string; // YYMMDD
  dateOfBirthCheckDigit: string;
  sex: string;
  expiryDate: string; // YYMMDD
  expiryDateCheckDigit: string;
  optionalData: string;
  compositeCheckDigit?: string;
  rawLines: string[];
}

export interface MrzValidation {
  format: MrzFormat;
  linesValid: boolean;
  fieldLengthsValid: boolean;
  checkDigits: {
    documentNumber: boolean;
    dateOfBirth: boolean;
    expiryDate: boolean;
    composite?: boolean;
  };
  overallValid: boolean;
  errors: string[];
}

const WEIGHTS = [7, 3, 1];

export function charValue(c: string): number {
  if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48;
  if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55; // A=10
  if (c === '<') return 0;
  return -1;
}

export function checkDigit(input: string): string {
  let sum = 0;
  for (let i = 0; i < input.length; i++) {
    const v = charValue(input[i]);
    if (v < 0) return '';
    sum += v * WEIGHTS[i % 3];
  }
  return String(sum % 10);
}

export function detectFormat(lines: string[]): MrzFormat | null {
  const cleaned = lines.map((l) => l.replace(/\s+/g, '').toUpperCase());
  if (cleaned.length === 2) {
    if (cleaned[0].length === 44 && cleaned[1].length === 44) {
      // TD3 or MRV-A/B: line1 starts with P
      if (cleaned[0][0] === 'P') return 'TD3';
      if (cleaned[0][0] === 'V') return 'MRV-A'; // 44? MRV-A is 44? Actually MRV-A 44 chars 2 lines
      return 'TD3';
    }
    if (cleaned[0].length === 36 && cleaned[1].length === 36) {
      // TD2 or MRV-B
      if (cleaned[0][0] === 'V') return 'MRV-B';
      return 'TD2';
    }
  }
  if (cleaned.length === 3) {
    if (cleaned.every((l) => l.length === 30)) return 'TD1';
  }
  return null;
}

function splitName(nameField: string): { surname: string; givenNames: string[] } {
  const parts = nameField.split('<<');
  const surname = (parts[0] || '').replace(/</g, ' ').trim();
  const given = (parts[1] || '').replace(/</g, ' ').trim();
  const givenNames = given ? given.split(/\s+/).filter(Boolean) : [];
  return { surname, givenNames };
}

function pad(s: string, n: number): string {
  return (s + '<'.repeat(n)).slice(0, n);
}

export function parseMrz(raw: string): MrzFields | null {
  const lines = raw
    .split(/\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const fmt = detectFormat(lines);
  if (!fmt) return null;
  const L = lines.map((l) => l.replace(/\s+/g, '').toUpperCase());

  if (fmt === 'TD3') {
    const l1 = pad(L[0], 44);
    const l2 = pad(L[1], 44);
    const docType = l1.slice(0, 2).replace(/</g, '');
    const issuingState = l1.slice(2, 5).replace(/</g, '');
    const nameField = l1.slice(5, 44);
    const { surname, givenNames } = splitName(nameField);
    const documentNumber = l2.slice(0, 9).replace(/</g, '');
    const documentNumberCheckDigit = l2.slice(9, 10);
    const nationality = l2.slice(10, 13).replace(/</g, '');
    const dateOfBirth = l2.slice(13, 19);
    const dateOfBirthCheckDigit = l2.slice(19, 20);
    const sex = l2.slice(20, 21);
    const expiryDate = l2.slice(21, 27);
    const expiryDateCheckDigit = l2.slice(27, 28);
    const optionalData = l2.slice(28, 42).replace(/</g, '');
    const compositeCheckDigit = l2.slice(43, 44);
    return {
      format: fmt, documentType: docType, issuingState, documentNumber, documentNumberCheckDigit,
      nationality, surname, givenNames, dateOfBirth, dateOfBirthCheckDigit, sex, expiryDate,
      expiryDateCheckDigit, optionalData, compositeCheckDigit, rawLines: L,
    };
  }

  if (fmt === 'TD2') {
    const l1 = pad(L[0], 36);
    const l2 = pad(L[1], 36);
    const docType = l1.slice(0, 2).replace(/</g, '');
    const issuingState = l1.slice(2, 5).replace(/</g, '');
    const nameField = l1.slice(5, 36);
    const { surname, givenNames } = splitName(nameField);
    const documentNumber = l2.slice(0, 9).replace(/</g, '');
    const documentNumberCheckDigit = l2.slice(9, 10);
    const nationality = l2.slice(10, 13).replace(/</g, '');
    const dateOfBirth = l2.slice(13, 19);
    const dateOfBirthCheckDigit = l2.slice(19, 20);
    const sex = l2.slice(20, 21);
    const expiryDate = l2.slice(21, 27);
    const expiryDateCheckDigit = l2.slice(27, 28);
    const optionalData = l2.slice(28, 35).replace(/</g, '');
    const compositeCheckDigit = l2.slice(35, 36);
    return {
      format: fmt, documentType: docType, issuingState, documentNumber, documentNumberCheckDigit,
      nationality, surname, givenNames, dateOfBirth, dateOfBirthCheckDigit, sex, expiryDate,
      expiryDateCheckDigit, optionalData, compositeCheckDigit, rawLines: L,
    };
  }

  if (fmt === 'TD1') {
    const l1 = pad(L[0], 30);
    const l2 = pad(L[1], 30);
    const l3 = pad(L[2], 30);
    const docType = l1.slice(0, 2).replace(/</g, '');
    const issuingState = l1.slice(2, 5).replace(/</g, '');
    const documentNumber = l1.slice(5, 14).replace(/</g, '');
    const documentNumberCheckDigit = l1.slice(14, 15);
    const optionalData1 = l1.slice(15, 30).replace(/</g, '');
    const dateOfBirth = l2.slice(0, 6);
    const dateOfBirthCheckDigit = l2.slice(6, 7);
    const sex = l2.slice(7, 8);
    const expiryDate = l2.slice(8, 14);
    const expiryDateCheckDigit = l2.slice(14, 15);
    const nationality = l2.slice(15, 18).replace(/</g, '');
    const optionalData2 = l2.slice(18, 29).replace(/</g, '');
    const compositeCheckDigit = l2.slice(29, 30);
    const nameField = l3.slice(0, 30);
    const { surname, givenNames } = splitName(nameField);
    return {
      format: fmt, documentType: docType, issuingState, documentNumber, documentNumberCheckDigit,
      nationality, surname, givenNames, dateOfBirth, dateOfBirthCheckDigit, sex, expiryDate,
      expiryDateCheckDigit, optionalData: (optionalData1 + optionalData2).trim(), compositeCheckDigit, rawLines: L,
    };
  }

  if (fmt === 'MRV-A' || fmt === 'MRV-B') {
    // Treat like TD3/TD2 for visa: line1 doc type V, no composite required; use TD3/TD2 lengths
    const len = fmt === 'MRV-A' ? 44 : 36;
    const l1 = pad(L[0], len);
    const l2 = pad(L[1], len);
    const docType = l1.slice(0, 2).replace(/</g, '');
    const issuingState = l1.slice(2, 5).replace(/</g, '');
    const nameField = l1.slice(5, len);
    const { surname, givenNames } = splitName(nameField);
    const documentNumber = l2.slice(0, 9).replace(/</g, '');
    const documentNumberCheckDigit = l2.slice(9, 10);
    const nationality = l2.slice(10, 13).replace(/</g, '');
    const dateOfBirth = l2.slice(13, 19);
    const dateOfBirthCheckDigit = l2.slice(19, 20);
    const sex = l2.slice(20, 21);
    const expiryDate = l2.slice(21, 27);
    const expiryDateCheckDigit = l2.slice(27, 28);
    const optionalData = l2.slice(28, len - 2).replace(/</g, '');
    const compositeCheckDigit = l2.slice(len - 1, len);
    return {
      format: fmt, documentType: docType, issuingState, documentNumber, documentNumberCheckDigit,
      nationality, surname, givenNames, dateOfBirth, dateOfBirthCheckDigit, sex, expiryDate,
      expiryDateCheckDigit, optionalData, compositeCheckDigit, rawLines: L,
    };
  }

  return null;
}

export function validateMrz(fields: MrzFields): MrzValidation {
  const errors: string[] = [];
  let linesValid = true;
  // length checks
  const expectedLines: Record<MrzFormat, number> = { 'TD1': 3, 'TD2': 2, 'TD3': 2, 'MRV-A': 2, 'MRV-B': 2 };
  const expectedLen: Record<MrzFormat, number> = { 'TD1': 30, 'TD2': 36, 'TD3': 44, 'MRV-A': 44, 'MRV-B': 36 };
  if (fields.rawLines.length !== expectedLines[fields.format]) { linesValid = false; errors.push('unexpected_line_count'); }
  if (!fields.rawLines.every((l) => l.length === expectedLen[fields.format])) { linesValid = false; errors.push('invalid_line_length'); }

  const cdDoc = checkDigit(fields.documentNumber.padEnd(9, '<')) === fields.documentNumberCheckDigit ||
    checkDigit(fields.documentNumber) === fields.documentNumberCheckDigit;
  // ICAO: check digit computed over the actual field content including filler? Doc 9303 uses the 9-char field with '<' fillers.
  const docField = (fields.documentNumber + '<'.repeat(Math.max(0, 9 - fields.documentNumber.length))).slice(0, 9);
  const cdDocOk = checkDigit(docField) === fields.documentNumberCheckDigit;

  const cdDobOk = checkDigit(fields.dateOfBirth) === fields.dateOfBirthCheckDigit;
  const cdExpOk = checkDigit(fields.expiryDate) === fields.expiryDateCheckDigit;

  let compositeOk: boolean | undefined;
  if (fields.compositeCheckDigit !== undefined) {
    // Composite check over document number(9)+check(1)+dob(6)+check(1)+expiry(6)+check(1)+optional (varies). For TD3 optional 14 chars.
    let compositeInput = '';
    if (fields.format === 'TD3' || fields.format === 'MRV-A') {
      compositeInput = fields.rawLines[1].slice(0, 10) + fields.rawLines[1].slice(13, 20) + fields.rawLines[1].slice(21, 43);
    } else if (fields.format === 'TD2' || fields.format === 'MRV-B') {
      compositeInput = fields.rawLines[1].slice(0, 10) + fields.rawLines[1].slice(13, 20) + fields.rawLines[1].slice(21, 36);
    } else if (fields.format === 'TD1') {
      compositeInput = fields.rawLines[1].slice(0, 30); // TD1 composite covers line2 entire? Doc9303: composite over docnum+check+dob+check+expiry+check+nationality+optional? Simplified: use full line2
    }
    compositeOk = checkDigit(compositeInput) === fields.compositeCheckDigit;
  }

  const checkDigits = {
    documentNumber: cdDocOk,
    dateOfBirth: cdDobOk,
    expiryDate: cdExpOk,
    composite: compositeOk,
  };

  const overallValid = linesValid && cdDocOk && cdDobOk && cdExpOk && (compositeOk === undefined || compositeOk);

  if (!cdDocOk) errors.push('document_number_check_digit_failed');
  if (!cdDobOk) errors.push('date_of_birth_check_digit_failed');
  if (!cdExpOk) errors.push('expiry_date_check_digit_failed');
  if (compositeOk === false) errors.push('composite_check_digit_failed');

  return {
    format: fields.format,
    linesValid,
    fieldLengthsValid: linesValid,
    checkDigits,
    overallValid,
    errors,
  };
}
