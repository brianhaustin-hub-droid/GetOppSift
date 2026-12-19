export type UserRole = 'contributor' | 'company' | 'admin';

export type AccountType = 'contributor' | 'company';

export type AuthProviderKind = 'google' | 'password';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  emailVerified: boolean;
  organizationName?: string;
  authProviders: AuthProviderKind[];
  onboardingStatus: 'pending_verification' | 'profile_incomplete' | 'active';
  createdAt: string;
  updatedAt: string;
}

export interface AuthErrorInfo {
  code: string;
  message: string;
  isConfigurationError?: boolean;
  missingSettings?: string[];
  pendingAccountLinkEmail?: string;
  existingMethods?: string[];
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  accountType: AccountType;
  organizationName?: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
}
