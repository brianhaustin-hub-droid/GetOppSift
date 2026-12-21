// Keyed HMAC over normalized document identifiers for duplicate-identity risk.
// Raw document numbers are never stored or logged.

import { createHmac } from 'node:crypto';

export function documentFingerprint(countryCode: string, documentType: string, documentNumber: string): string | null {
  const key = process.env.IDENTITY_DUPLICATE_HMAC_KEY;
  if (!key) return null;
  const normalized = `${String(countryCode).toUpperCase()}|${String(documentType).toLowerCase()}|${String(documentNumber).replace(/\s+/g, '').toUpperCase()}`;
  return createHmac('sha256', key).update(normalized).digest('hex');
}
