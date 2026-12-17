import { apiRequest } from '../lib/api';
import {
  IdentityVerificationProviderMetadata,
  LinkedInVerificationSubmission,
} from '../types/verification';

export interface VerificationArchitectureStatus {
  identityVerification: IdentityVerificationProviderMetadata;
  linkedinVerification: {
    mode: 'profile_url_review';
    oauthLoginSupported: false;
    automatedScrapingEnabled: false;
  };
}

export async function fetchVerificationArchitecture(): Promise<VerificationArchitectureStatus> {
  return apiRequest<VerificationArchitectureStatus>('/api/verification/architecture');
}

export async function validateLinkedInVerificationDraft(
  submission: LinkedInVerificationSubmission,
): Promise<{
  valid: boolean;
  normalizedUrl: string;
  statusOnSubmit: 'pending_review';
}> {
  return apiRequest('/api/verification/linkedin/validate-url', {
    method: 'POST',
    body: JSON.stringify(submission),
  });
}
