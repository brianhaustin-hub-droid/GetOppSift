// Deletion receipt generation for identity data.

import { randomUUID } from 'node:crypto';

export interface DeletionReceipt {
  receiptReference: string;
  requestedAt: string;
  completedAt: string;
  categoriesDeleted: string[];
  residualRetentionDisclosure: string;
}

export function buildReceiptReference(): string {
  return `IDDEL-${randomUUID()}`;
}

export function createDeletionReceipt(categories: string[]): DeletionReceipt {
  const now = new Date().toISOString();
  return {
    receiptReference: buildReceiptReference(),
    requestedAt: now,
    completedAt: now,
    categoriesDeleted: categories,
    residualRetentionDisclosure:
      'Minimal verification status and audit record may be retained where lawful. Raw images, biometric templates, OCR output and extracted fields are removed. Provider backups may retain encrypted copies per provider retention policy.',
  };
}

export const DELETABLE_CATEGORIES = [
  'front_image', 'back_image', 'passport_scan', 'face_image', 'biometric_template',
  'ocr_output', 'extracted_fields', 'evidence_records', 'pending_review_attachments', 'processing_artifacts',
];
