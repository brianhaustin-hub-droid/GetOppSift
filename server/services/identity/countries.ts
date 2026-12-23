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
  AF: { name: 'Afghanistan', alpha3: 'AFG' },
  AL: { name: 'Albania', alpha3: 'ALB' },
  AD: { name: 'Andorra', alpha3: 'AND' },
  AG: { name: 'Antigua and Barbuda', alpha3: 'ATG' },
  AR: { name: 'Argentina', alpha3: 'ARG' },
  AM: { name: 'Armenia', alpha3: 'ARM' },
  AU: { name: 'Australia', alpha3: 'AUS' },
  AT: { name: 'Austria', alpha3: 'AUT' },
  AZ: { name: 'Azerbaijan', alpha3: 'AZE' },
  BS: { name: 'Bahamas', alpha3: 'BHS' },
  BH: { name: 'Bahrain', alpha3: 'BHR' },
  BD: { name: 'Bangladesh', alpha3: 'BGD' },
  BB: { name: 'Barbados', alpha3: 'BRB' },
  BY: { name: 'Belarus', alpha3: 'BLR' },
  BE: { name: 'Belgium', alpha3: 'BEL' },
  BZ: { name: 'Belize', alpha3: 'BLZ' },
  BT: { name: 'Bhutan', alpha3: 'BTN' },
  BO: { name: 'Bolivia', alpha3: 'BOL' },
  BA: { name: 'Bosnia and Herzegovina', alpha3: 'BIH' },
  BR: { name: 'Brazil', alpha3: 'BRA' },
  BN: { name: 'Brunei', alpha3: 'BRN' },
  BG: { name: 'Bulgaria', alpha3: 'BGR' },
  KH: { name: 'Cambodia', alpha3: 'KHM' },
  CA: { name: 'Canada', alpha3: 'CAN' },
  CL: { name: 'Chile', alpha3: 'CHL' },
  CN: { name: 'China', alpha3: 'CHN' },
  CO: { name: 'Colombia', alpha3: 'COL' },
  CR: { name: 'Costa Rica', alpha3: 'CRI' },
  HR: { name: 'Croatia', alpha3: 'HRV' },
  CU: { name: 'Cuba', alpha3: 'CUB' },
  CY: { name: 'Cyprus', alpha3: 'CYP' },
  CZ: { name: 'Czechia', alpha3: 'CZE' },
  DK: { name: 'Denmark', alpha3: 'DNK' },
  DM: { name: 'Dominica', alpha3: 'DMA' },
  DO: { name: 'Dominican Republic', alpha3: 'DOM' },
  EC: { name: 'Ecuador', alpha3: 'ECU' },
  SV: { name: 'El Salvador', alpha3: 'SLV' },
  EE: { name: 'Estonia', alpha3: 'EST' },
  FJ: { name: 'Fiji', alpha3: 'FJI' },
  FI: { name: 'Finland', alpha3: 'FIN' },
  FR: { name: 'France', alpha3: 'FRA' },
  GE: { name: 'Georgia', alpha3: 'GEO' },
  DE: { name: 'Germany', alpha3: 'DEU' },
  GR: { name: 'Greece', alpha3: 'GRC' },
  GD: { name: 'Grenada', alpha3: 'GRD' },
  GT: { name: 'Guatemala', alpha3: 'GTM' },
  GY: { name: 'Guyana', alpha3: 'GUY' },
  HT: { name: 'Haiti', alpha3: 'HTI' },
  HN: { name: 'Honduras', alpha3: 'HND' },
  HU: { name: 'Hungary', alpha3: 'HUN' },
  IS: { name: 'Iceland', alpha3: 'ISL' },
  IN: { name: 'India', alpha3: 'IND' },
  ID: { name: 'Indonesia', alpha3: 'IDN' },
  IR: { name: 'Iran', alpha3: 'IRN' },
  IQ: { name: 'Iraq', alpha3: 'IRQ' },
  IE: { name: 'Ireland', alpha3: 'IRL' },
  IL: { name: 'Israel', alpha3: 'ISR' },
  IT: { name: 'Italy', alpha3: 'ITA' },
  JM: { name: 'Jamaica', alpha3: 'JAM' },
  JP: { name: 'Japan', alpha3: 'JPN' },
  JO: { name: 'Jordan', alpha3: 'JOR' },
  KZ: { name: 'Kazakhstan', alpha3: 'KAZ' },
  KE: { name: 'Kenya', alpha3: 'KEN' },
  KI: { name: 'Kiribati', alpha3: 'KIR' },
  KW: { name: 'Kuwait', alpha3: 'KWT' },
  KG: { name: 'Kyrgyzstan', alpha3: 'KGZ' },
  LA: { name: 'Laos', alpha3: 'LAO' },
  LV: { name: 'Latvia', alpha3: 'LVA' },
  LB: { name: 'Lebanon', alpha3: 'LBN' },
  LI: { name: 'Liechtenstein', alpha3: 'LIE' },
  LT: { name: 'Lithuania', alpha3: 'LTU' },
  LU: { name: 'Luxembourg', alpha3: 'LUX' },
  MY: { name: 'Malaysia', alpha3: 'MYS' },
  MV: { name: 'Maldives', alpha3: 'MDV' },
  MT: { name: 'Malta', alpha3: 'MLT' },
  MH: { name: 'Marshall Islands', alpha3: 'MHL' },
  MX: { name: 'Mexico', alpha3: 'MEX' },
  FM: { name: 'Micronesia', alpha3: 'FSM' },
  MD: { name: 'Moldova', alpha3: 'MDA' },
  MC: { name: 'Monaco', alpha3: 'MCO' },
  MN: { name: 'Mongolia', alpha3: 'MNG' },
  ME: { name: 'Montenegro', alpha3: 'MNE' },
  MM: { name: 'Myanmar', alpha3: 'MMR' },
  NR: { name: 'Nauru', alpha3: 'NRU' },
  NP: { name: 'Nepal', alpha3: 'NPL' },
  NL: { name: 'Netherlands', alpha3: 'NLD' },
  NZ: { name: 'New Zealand', alpha3: 'NZL' },
  NI: { name: 'Nicaragua', alpha3: 'NIC' },
  KP: { name: 'North Korea', alpha3: 'PRK' },
  MK: { name: 'North Macedonia', alpha3: 'MKD' },
  NO: { name: 'Norway', alpha3: 'NOR' },
  OM: { name: 'Oman', alpha3: 'OMN' },
  PK: { name: 'Pakistan', alpha3: 'PAK' },
  PW: { name: 'Palau', alpha3: 'PLW' },
  PS: { name: 'Palestine', alpha3: 'PSE' },
  PA: { name: 'Panama', alpha3: 'PAN' },
  PG: { name: 'Papua New Guinea', alpha3: 'PNG' },
  PY: { name: 'Paraguay', alpha3: 'PRY' },
  PE: { name: 'Peru', alpha3: 'PER' },
  PH: { name: 'Philippines', alpha3: 'PHL' },
  PL: { name: 'Poland', alpha3: 'POL' },
  PT: { name: 'Portugal', alpha3: 'PRT' },
  QA: { name: 'Qatar', alpha3: 'QAT' },
  RO: { name: 'Romania', alpha3: 'ROU' },
  RU: { name: 'Russia', alpha3: 'RUS' },
  KN: { name: 'Saint Kitts and Nevis', alpha3: 'KNA' },
  LC: { name: 'Saint Lucia', alpha3: 'LCA' },
  VC: { name: 'Saint Vincent and the Grenadines', alpha3: 'VCT' },
  WS: { name: 'Samoa', alpha3: 'WSM' },
  SM: { name: 'San Marino', alpha3: 'SMR' },
  SA: { name: 'Saudi Arabia', alpha3: 'SAU' },
  RS: { name: 'Serbia', alpha3: 'SRB' },
  SG: { name: 'Singapore', alpha3: 'SGP' },
  SK: { name: 'Slovakia', alpha3: 'SVK' },
  SI: { name: 'Slovenia', alpha3: 'SVN' },
  SB: { name: 'Solomon Islands', alpha3: 'SLB' },
  ZA: { name: 'South Africa', alpha3: 'ZAF' },
  KR: { name: 'South Korea', alpha3: 'KOR' },
  ES: { name: 'Spain', alpha3: 'ESP' },
  LK: { name: 'Sri Lanka', alpha3: 'LKA' },
  SR: { name: 'Suriname', alpha3: 'SUR' },
  SE: { name: 'Sweden', alpha3: 'SWE' },
  CH: { name: 'Switzerland', alpha3: 'CHE' },
  SY: { name: 'Syria', alpha3: 'SYR' },
  TW: { name: 'Taiwan', alpha3: 'TWN' },
  TJ: { name: 'Tajikistan', alpha3: 'TJK' },
  TH: { name: 'Thailand', alpha3: 'THA' },
  TL: { name: 'Timor-Leste', alpha3: 'TLS' },
  TO: { name: 'Tonga', alpha3: 'TON' },
  TT: { name: 'Trinidad and Tobago', alpha3: 'TTO' },
  TR: { name: 'Turkey', alpha3: 'TUR' },
  TM: { name: 'Turkmenistan', alpha3: 'TKM' },
  TV: { name: 'Tuvalu', alpha3: 'TUV' },
  UA: { name: 'Ukraine', alpha3: 'UKR' },
  AE: { name: 'United Arab Emirates', alpha3: 'ARE' },
  GB: { name: 'United Kingdom', alpha3: 'GBR' },
  US: { name: 'United States', alpha3: 'USA' },
  UY: { name: 'Uruguay', alpha3: 'URY' },
  UZ: { name: 'Uzbekistan', alpha3: 'UZB' },
  VU: { name: 'Vanuatu', alpha3: 'VUT' },
  VA: { name: 'Vatican City', alpha3: 'VAT' },
  VE: { name: 'Venezuela', alpha3: 'VEN' },
  VN: { name: 'Vietnam', alpha3: 'VNM' },
  YE: { name: 'Yemen', alpha3: 'YEM' },
};;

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
