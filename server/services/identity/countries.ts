// Versioned country and document registry for global identity verification.

export type SupportLevel = 0 | 1 | 2 | 3 | 4 | 5;
export const SUPPORT_LEVEL_LABEL: Record<SupportLevel, string> = {
  0: 'Country selectable (no automated profile)',
  1: 'Data extraction (OCR)',
  2: 'Structural validation',
  3: 'Integrity verification',
  4: 'Additional identity evidence',
  5: 'Final reviewed outcome',
};

export interface DocumentProfile {
  profileId: string;
  country: string; // ISO alpha-2
  issuingAuthority: string;
  category: 'passport' | 'national_id' | 'drivers_license' | 'residence_permit' | 'government_id' | 'other';
  family: string;
  version: string;
  issuanceRange: string;
  ocrLanguages: string[];
  mrzType: 'TD1' | 'TD2' | 'TD3' | 'MRV-A' | 'MRV-B' | 'none';
  barcode: 'none' | 'pdf417' | 'qr' | 'aztec' | 'datamatrix';
  qrVerification: boolean;
  nfc: boolean;
  digitalSignature: boolean;
  requiredFields: string[];
  supportLevel: SupportLevel;
  supportedChecks: string[];
  unsupportedChecks: string[];
  lastReviewed: string;
  status: 'active' | 'draft' | 'deprecated';
}

export interface CountryEntry {
  code: string; // ISO alpha-2
  name: string;
  alpha3: string;
  documents: string[]; // profile ids
  supportLevel: SupportLevel;
}

// Existing application country registry (21 countries). Expanded entries can be added here.
const COUNTRY_NAMES: Record<string, { name: string; alpha3: string }> = {
  AU: { name: 'Australia', alpha3: 'AUS' },
  BR: { name: 'Brazil', alpha3: 'BRA' },
  CA: { name: 'Canada', alpha3: 'CAN' },
  DE: { name: 'Germany', alpha3: 'DEU' },
  ES: { name: 'Spain', alpha3: 'ESP' },
  FR: { name: 'France', alpha3: 'FRA' },
  GB: { name: 'United Kingdom', alpha3: 'GBR' },
  IN: { name: 'India', alpha3: 'IND' },
  IE: { name: 'Ireland', alpha3: 'IRL' },
  IT: { name: 'Italy', alpha3: 'ITA' },
  JP: { name: 'Japan', alpha3: 'JPN' },
  KE: { name: 'Kenya', alpha3: 'KEN' },
  MX: { name: 'Mexico', alpha3: 'MEX' },
  NG: { name: 'Nigeria', alpha3: 'NGA' },
  NL: { name: 'Netherlands', alpha3: 'NLD' },
  NZ: { name: 'New Zealand', alpha3: 'NZL' },
  PH: { name: 'Philippines', alpha3: 'PHL' },
  PL: { name: 'Poland', alpha3: 'POL' },
  SG: { name: 'Singapore', alpha3: 'SGP' },
  US: { name: 'United States', alpha3: 'USA' },
  ZA: { name: 'South Africa', alpha3: 'ZAF' },
};

export const COUNTRIES: CountryEntry[] = Object.keys(COUNTRY_NAMES).map((code) => ({
  code,
  name: COUNTRY_NAMES[code].name,
  alpha3: COUNTRY_NAMES[code].alpha3,
  documents: [],
  supportLevel: 0,
}));

// Universal ICAO passport profile (Level 2 structural for all passports with MRZ).
const UNIVERSAL_PASSPORT: DocumentProfile = {
  profileId: 'universal-passport-icao-v1',
  country: 'ALL',
  issuingAuthority: 'ICAO member states',
  category: 'passport',
  family: 'machine_readable_travel_document',
  version: '1',
  issuanceRange: 'all',
  ocrLanguages: ['eng'],
  mrzType: 'TD3',
  barcode: 'none',
  qrVerification: false,
  nfc: false,
  digitalSignature: false,
  requiredFields: ['surname', 'givenNames', 'dateOfBirth', 'expiryDate', 'nationality', 'documentNumber', 'issuingState'],
  supportLevel: 2,
  supportedChecks: ['ocr', 'mrz_check_digits', 'field_cross_consistency', 'date_validation', 'name_normalization'],
  unsupportedChecks: ['issuer_signature', 'nfc_chip', 'barcode_signature', 'visual_layout_profile'],
  lastReviewed: '2026-12-21',
  status: 'active',
};

// Kenya national ID profile (Level 2 structural, initial national profile).
const KENYA_NATIONAL_ID: DocumentProfile = {
  profileId: 'ke-national-id-v1',
  country: 'KE',
  issuingAuthority: 'National Registration Bureau, Kenya',
  category: 'national_id',
  family: 'kenya_national_id',
  version: '1',
  issuanceRange: '2010-present (documented generations)',
  ocrLanguages: ['eng', 'swa'],
  mrzType: 'none',
  barcode: 'none',
  qrVerification: false,
  nfc: false,
  digitalSignature: false,
  requiredFields: ['fullName', 'idNumber', 'dateOfBirth', 'sex'],
  supportLevel: 2,
  supportedChecks: ['ocr', 'id_number_structure', 'date_validation', 'name_normalization'],
  unsupportedChecks: ['issuer_signature', 'barcode_signature', 'visual_layout_profile', 'nfc_chip'],
  lastReviewed: '2026-12-21',
  status: 'active',
};

export const DOCUMENT_PROFILES: DocumentProfile[] = [UNIVERSAL_PASSPORT, KENYA_NATIONAL_ID];

export function getCountry(code: string): CountryEntry | undefined {
  return COUNTRIES.find((c) => c.code.toUpperCase() === String(code).toUpperCase());
}

export function isCountrySelectable(code: string): boolean {
  // Any ISO-like code accepted; unknown becomes Level 0 selectable via fallback.
  return /^[A-Z]{2}$/i.test(String(code).trim());
}

export function getProfilesForCountry(countryCode: string, docType?: string): DocumentProfile[] {
  const cc = String(countryCode).toUpperCase();
  return DOCUMENT_PROFILES.filter((p) => (p.country === 'ALL' || p.country === cc) && (!docType || p.category === docType));
}

export function getProfile(profileId: string): DocumentProfile | undefined {
  return DOCUMENT_PROFILES.find((p) => p.profileId === profileId);
}

export function universalPassportProfile(): DocumentProfile {
  return UNIVERSAL_PASSPORT;
}

export function supportLevelFor(countryCode: string, docType: string): SupportLevel {
  const profiles = getProfilesForCountry(countryCode, docType);
  if (profiles.length === 0) return 0;
  return Math.max(...profiles.map((p) => p.supportLevel)) as SupportLevel;
}
