// Deterministic, explainable risk assessment engine for identity verification.

export type RiskOutcome = 'low_risk' | 'needs_additional_check' | 'manual_review_required' | 'high_risk_review' | 'technical_failure';

export interface RiskSignal {
  signal: string;
  result: 'pass' | 'fail' | 'unavailable' | 'not_run' | 'review_required';
  source: string;
  confidence?: number;
  limitations?: string;
  timestamp: string;
}

export interface RiskAssessment {
  outcome: RiskOutcome;
  signals: RiskSignal[];
  requiresHumanReview: boolean;
  limitations: string[];
}

export interface RiskInput {
  mrzValid?: boolean;
  mrzAvailable?: boolean;
  documentProfileSupported?: boolean;
  dateConsistent?: boolean;
  nameConsistent?: boolean;
  imageQualitySufficient?: boolean;
  issuerSignatureVerified?: boolean; // unavailable by default
  nfcChipAuthenticated?: boolean; // unavailable by default
  barcodeSignatureVerified?: boolean; // unavailable by default
  duplicateIdentitySignal?: boolean;
  captureQualityIssues?: string[];
  technicalFailures?: string[];
}

export function assessRisk(input: RiskInput): RiskAssessment {
  const now = new Date().toISOString();
  const signals: RiskSignal[] = [];
  const limitations: string[] = [];
  let requiresHumanReview = false;

  const push = (s: RiskSignal) => signals.push(s);

  // Document profile
  push({
    signal: 'document_profile_supported',
    result: input.documentProfileSupported ? 'pass' : 'fail',
    source: 'document_registry',
    timestamp: now,
    limitations: input.documentProfileSupported ? undefined : 'No automated profile for this document version.',
  });
  if (!input.documentProfileSupported) limitations.push('Document profile not automated; manual review route available.');

  // MRZ
  if (input.mrzAvailable) {
    push({
      signal: 'mrz_valid',
      result: input.mrzValid ? 'pass' : 'fail',
      source: 'icao_mrz',
      timestamp: now,
    });
  } else {
    push({ signal: 'mrz_valid', result: 'unavailable', source: 'icao_mrz', timestamp: now, limitations: 'No MRZ on this document.' });
    limitations.push('MRZ not available for this document.');
  }

  // Dates
  push({
    signal: 'date_consistent',
    result: input.dateConsistent === undefined ? 'not_run' : (input.dateConsistent ? 'pass' : 'fail'),
    source: 'date_validation',
    timestamp: now,
  });

  // Name
  push({
    signal: 'name_consistent',
    result: input.nameConsistent === undefined ? 'not_run' : (input.nameConsistent ? 'pass' : 'review_required'),
    source: 'name_comparison',
    timestamp: now,
  });
  if (input.nameConsistent === false) requiresHumanReview = true;

  // Image quality
  push({
    signal: 'image_quality_sufficient',
    result: input.imageQualitySufficient === undefined ? 'not_run' : (input.imageQualitySufficient ? 'pass' : 'fail'),
    source: 'image_quality',
    timestamp: now,
  });

  // Issuer signature (unavailable unless implemented)
  push({
    signal: 'issuer_signature_verified',
    result: input.issuerSignatureVerified ? 'pass' : 'unavailable',
    source: 'issuer_signature',
    timestamp: now,
    limitations: 'Issuer signature verification not yet implemented for this document.',
  });
  limitations.push('Issuer signature verification unavailable.');

  // NFC
  push({
    signal: 'nfc_chip_authenticated',
    result: input.nfcChipAuthenticated ? 'pass' : 'unavailable',
    source: 'nfc',
    timestamp: now,
    limitations: 'NFC not verified (platform or user device limitation).',
  });

  // Barcode signature
  push({
    signal: 'barcode_signature_verified',
    result: input.barcodeSignatureVerified ? 'pass' : 'unavailable',
    source: 'barcode',
    timestamp: now,
    limitations: 'Barcode signature verification unavailable unless document supports signed barcode.',
  });

  // Duplicate identity
  if (input.duplicateIdentitySignal) {
    push({ signal: 'duplicate_identity_signal', result: 'review_required', source: 'duplicate_detection', timestamp: now });
    requiresHumanReview = true;
  } else {
    push({ signal: 'duplicate_identity_signal', result: 'pass', source: 'duplicate_detection', timestamp: now });
  }

  // Tampering signal from capture issues
  if (input.captureQualityIssues && input.captureQualityIssues.length > 0) {
    push({ signal: 'document_tampering_signal', result: 'review_required', source: 'image_integrity', timestamp: now, limitations: input.captureQualityIssues.join('; ') });
    requiresHumanReview = true;
  } else {
    push({ signal: 'document_tampering_signal', result: 'pass', source: 'image_integrity', timestamp: now });
  }

  // Technical failures
  if (input.technicalFailures && input.technicalFailures.length > 0) {
    return { outcome: 'technical_failure', signals, requiresHumanReview: true, limitations: [...limitations, ...input.technicalFailures] };
  }

  // Determine outcome
  let outcome: RiskOutcome;
  if (!input.documentProfileSupported) {
    outcome = 'manual_review_required';
    requiresHumanReview = true;
  } else if (input.mrzAvailable && input.mrzValid === false) {
    outcome = 'high_risk_review';
    requiresHumanReview = true;
  } else if (input.nameConsistent === false || input.duplicateIdentitySignal) {
    outcome = 'manual_review_required';
    requiresHumanReview = true;
  } else if (input.imageQualitySufficient === false) {
    outcome = 'needs_additional_check';
  } else {
    // Even when all available checks pass, authenticity not proven -> at most structural; human review for final
    outcome = 'needs_additional_check';
  }

  return { outcome, signals, requiresHumanReview, limitations };
}
