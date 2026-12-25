// External identity provider foundation. Defines contracts only; no real
// provider is integrated and all methods are disabled.

export interface ExternalIdentityVerificationRequest {
  caseReference: string;
  countryCode: string;
  documentType: 'passport' | 'national_id' | 'drivers_license';
  callbackUrl: string;
}

export interface ExternalIdentityVerificationResponse {
  providerCaseId: string;
  status: 'pending' | 'approved' | 'declined' | 'review' | 'error';
  redirectUrl?: string;
}

export interface ExternalIdentityWebhookPayload {
  providerCaseId: string;
  status: 'approved' | 'declined' | 'review' | 'correction';
  caseReference?: string;
  signature?: string;
}

export interface ExternalIdentityProvider {
  readonly name: string;
  isConfigured(): boolean;
  isEnabled(): boolean;
  createVerification(request: ExternalIdentityVerificationRequest): Promise<ExternalIdentityVerificationResponse>;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}

export class DisabledExternalIdentityProvider implements ExternalIdentityProvider {
  readonly name = 'disabled';
  isConfigured(): boolean {
    return false;
  }
  isEnabled(): boolean {
    return false;
  }
  async createVerification(): Promise<ExternalIdentityVerificationResponse> {
    throw new Error('External identity provider is not configured; first-party verification remains active.');
  }
  verifyWebhookSignature(): boolean {
    return false;
  }
}

export function getExternalIdentityProvider(): ExternalIdentityProvider {
  return new DisabledExternalIdentityProvider();
}