export type UserRole = 'contributor' | 'company' | 'admin';

export type AccountType = 'contributor' | 'company';

export type AuthProviderKind = 'google' | 'password';

/**
 * Browser-side representation of the signed-in Supabase Auth user.
 * Authorization roles and organization claims live in UserProfile and always
 * come from the Express API (/api/v1/auth/me), never from Supabase metadata.
 */
export interface AuthUser {
  requestedCompanyName?: string;
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  authProviders: AuthProviderKind[];
}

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
