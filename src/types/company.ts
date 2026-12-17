export interface CompanyOrganization {
  id: string;
  name: string;
  authorizedRepresentativeUid: string;
  authorizedRepresentativeName: string;
  businessEmail: string;
  verificationStatus: 'pending' | 'verified' | 'action_required';
  countryCode?: string;
  createdAt: string;
  updatedAt: string;
}

export type EnquiryTopic =
  | 'company_project'
  | 'enterprise_evaluation'
  | 'contributor_support'
  | 'verification_privacy'
  | 'general';

export interface CompanyEnquiryPayload {
  fullName: string;
  email: string;
  organizationName: string;
  topic: EnquiryTopic;
  country: string;
  message: string;
}

export interface CompanyEnquiryResponse {
  referenceId: string;
  receivedAt: string;
  message: string;
}
