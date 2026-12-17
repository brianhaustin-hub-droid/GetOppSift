export type LinkedInVerificationStatus =
  | 'not_submitted'
  | 'pending_review'
  | 'verified'
  | 'rejected'
  | 'action_required';

export interface LinkedInVerificationSubmission {
  profileUrl: string;
  ownershipConfirmed: boolean;
  reviewConsentAccepted: boolean;
}

export interface LinkedInVerificationRecord {
  uid: string;
  profileUrl: string | null;
  status: LinkedInVerificationStatus;
  ownershipConfirmed: boolean;
  reviewConsentAccepted: boolean;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewerNote: string | null;
}

export type IdentityVerificationStatus =
  | 'not_started'
  | 'pending'
  | 'verified'
  | 'failed'
  | 'manual_review';

export type AcceptedDocumentType = 'passport' | 'national_id' | 'drivers_license';

export interface IdentityVerificationProviderMetadata {
  providerName: string;
  configured: boolean;
  supportedDocumentTypes: AcceptedDocumentType[];
  requiresServerSession: true;
  storesRawDocumentsInFirestore: false;
}

export interface IdentityVerificationRecord {
  uid: string;
  countryCode: string | null;
  selectedDocumentType: AcceptedDocumentType | null;
  providerReferenceId: string | null;
  status: IdentityVerificationStatus;
  submittedAt: string | null;
  updatedAt: string | null;
  supportInstructions: string;
}
