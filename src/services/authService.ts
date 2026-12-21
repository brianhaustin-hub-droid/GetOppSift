import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { getSupabaseClient, setRememberMePreference } from '../lib/supabaseClient';
import {
  AccountType,
  AuthErrorInfo,
  AuthProviderKind,
  AuthUser,
  RegisterPayload,
  UserProfile,
} from '../types/auth';

export class OppSiftAuthError extends Error {
  public readonly info: AuthErrorInfo;

  constructor(info: AuthErrorInfo) {
    super(info.message);
    this.name = 'OppSiftAuthError';
    this.info = info;
  }
}

function createMissingConfigError(): OppSiftAuthError {
  return new OppSiftAuthError({
    code: 'auth/unavailable',
    message:
      'Live account sign-in is currently unavailable while authentication services are offline.',
    isConfigurationError: true,
    missingSettings: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'],
  });
}

function mapSupabaseError(error: unknown): OppSiftAuthError {
  if (error instanceof OppSiftAuthError) {
    return error;
  }
  const raw = error as { code?: string; message?: string; status?: number } | null;
  const code = raw?.code || 'auth/unknown';
  const message = (raw?.message || '').toLowerCase();

  if (
    code === 'email_address_invalid' ||
    code === 'invalid_email' ||
    message.includes('invalid email') ||
    message.includes('unable to validate email')
  ) {
    return new OppSiftAuthError({ code: 'auth/invalid-email', message: 'Enter a valid email address.' });
  }
  if (code === 'user_banned') {
    return new OppSiftAuthError({
      code: 'auth/user-disabled',
      message: 'This account has been disabled. Contact OppSift support for assistance.',
    });
  }
  if (
    code === 'invalid_credentials' ||
    message.includes('invalid login credentials')
  ) {
    return new OppSiftAuthError({
      code: 'auth/invalid-credential',
      message: 'The email or password you entered is incorrect.',
    });
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return new OppSiftAuthError({
      code: 'auth/email-not-verified',
      message: 'Verify your email address before signing in.',
    });
  }
  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already been registered') ||
    message.includes('already registered')
  ) {
    return new OppSiftAuthError({
      code: 'auth/email-already-in-use',
      message:
        'An account with this email already exists. Sign in with your existing method to link accounts.',
    });
  }
  if (code === 'weak_password' || message.includes('password should be')) {
    return new OppSiftAuthError({
      code: 'auth/weak-password',
      message: 'Choose a stronger password with at least 8 characters, including letters and numbers.',
    });
  }
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    message.includes('rate limit') ||
    message.includes('too many')
  ) {
    return new OppSiftAuthError({
      code: 'auth/too-many-requests',
      message: 'Too many attempts. Wait a moment before trying again.',
    });
  }
  if (
    code === 'signup_disabled' ||
    message.includes('signups not allowed') ||
    message.includes('signup is disabled')
  ) {
    return new OppSiftAuthError({
      code: 'auth/operation-not-allowed',
      message: 'New account registration is currently unavailable.',
    });
  }

  return new OppSiftAuthError({
    code,
    message: raw?.message || 'Unable to complete authentication request.',
  });
}

function readAuthProviders(user: SupabaseUser): AuthProviderKind[] {
  const appProviders = (user.app_metadata as { providers?: unknown } | undefined)?.providers;
  const raw: string[] = [
    ...(Array.isArray(appProviders) ? appProviders.filter((p): p is string => typeof p === 'string') : []),
    ...((user.identities || []).map((identity) => identity.provider)),
  ];
  const providers: AuthProviderKind[] = [];
  for (const provider of raw) {
    const normalized: AuthProviderKind = provider === 'google' ? 'google' : 'password';
    if (!providers.includes(normalized)) providers.push(normalized);
  }
  if (providers.length === 0) providers.push('password');
  return providers;
}

export function mapSupabaseUser(user: SupabaseUser): AuthUser {
  const email = user.email || '';
  const metadata = (user.user_metadata || {}) as Record<string, unknown>;
  const fullName = typeof metadata.full_name === 'string' ? metadata.full_name.trim() : '';
  return {
    uid: user.id,
    email,
    displayName: fullName || email.split('@')[0] || 'OppSift Member',
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
    authProviders: readAuthProviders(user),
    requestedCompanyName:
      metadata.requested_account_type === 'company' && typeof metadata.organization_name === 'string'
        ? metadata.organization_name.trim()
        : undefined,
  };
}

function buildFallbackProfile(user: AuthUser): UserProfile {
  const now = new Date().toISOString();
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    // The database provisioning trigger creates every new account as a
    // contributor. Trusted roles are always read from /api/v1/auth/me.
    role: 'contributor',
    emailVerified: user.emailVerified,
    authProviders: user.authProviders,
    onboardingStatus: user.emailVerified ? 'profile_incomplete' : 'pending_verification',
    createdAt: now,
    updatedAt: now,
  };
}

interface TrustedAccountResponse {
  ok?: boolean;
  account?: {
    uid?: unknown;
    email?: unknown;
    displayName?: unknown;
    role?: unknown;
    organizationName?: unknown;
  };
}

/**
 * Loads the trusted OppSift profile (role and organization claims) from the
 * Express API. Authorization data never comes from Supabase user metadata.
 */
async function fetchTrustedProfile(
  session: Session,
  user: AuthUser,
): Promise<UserProfile | null> {
  try {
    const res = await fetch('/api/v1/auth/me', {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
    });
    if (!res.ok) return null;
    let data = (await res.json()) as TrustedAccountResponse;
    let account = data.account;

    // Company sign-ups start as contributor rows by database policy. Once the
    // user has a real Supabase session, the server may provision an organization
    // and owner membership from the requested company name. This is a trusted
    // server action; the browser never assigns roles.
    const meta = (user as AuthUser & { requestedCompanyName?: string }).requestedCompanyName;
    if (
      data.ok &&
      account?.role === 'contributor' &&
      user.emailVerified &&
      meta
    ) {
      const provision = await fetch('/api/v1/companies/provision', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ organizationName: meta, country: '' }),
      });
      if (provision.ok) {
        const refreshed = await fetch('/api/v1/auth/me', {
          headers: { Accept: 'application/json', Authorization: `Bearer ${session.access_token}` },
        });
        if (refreshed.ok) {
          data = (await refreshed.json()) as TrustedAccountResponse;
          account = data.account;
        }
      }
    }
    if (!data.ok || !account || typeof account.uid !== 'string') return null;
    const role =
      account.role === 'admin' || account.role === 'company' ? account.role : 'contributor';
    const now = new Date().toISOString();
    return {
      uid: account.uid,
      email: typeof account.email === 'string' && account.email ? account.email : user.email,
      displayName:
        typeof account.displayName === 'string' && account.displayName
          ? account.displayName
          : user.displayName,
      role,
      emailVerified: user.emailVerified,
      organizationName:
        typeof account.organizationName === 'string' && account.organizationName
          ? account.organizationName
          : undefined,
      authProviders: user.authProviders,
      onboardingStatus: user.emailVerified ? 'profile_incomplete' : 'pending_verification',
      createdAt: now,
      updatedAt: now,
    };
  } catch {
    return null;
  }
}

function emailRedirectUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

export async function signInWithGoogle(
  _accountType?: AccountType,
  _organizationName?: string,
): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw createMissingConfigError();
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: emailRedirectUrl('/verify-email'),
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) {
    throw mapSupabaseError(error);
  }
  // The browser is navigating to Google. Keep the caller pending until the
  // redirect completes so the UI does not continue with an empty profile.
  return new Promise<UserProfile>(() => {});
}

export async function registerWithEmail(payload: RegisterPayload): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw createMissingConfigError();
  }
  if (!payload.acceptedTerms || !payload.acceptedPrivacy) {
    throw new OppSiftAuthError({
      code: 'auth/consent-required',
      message: 'You must accept the Terms of Service and Privacy Policy to create an account.',
    });
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email: payload.email.trim(),
      password: payload.password,
      options: {
        // full_name is used by the trusted database provisioning trigger.
        // The requested account type is recorded for future server provisioning
        // only and is never used for authorization.
        data: {
          full_name: payload.fullName.trim(),
          requested_account_type: payload.accountType,
          organization_name: payload.organizationName?.trim() || null,
        },
        emailRedirectTo: emailRedirectUrl('/verify-email'),
      },
    });
    if (error) {
      throw error;
    }
    if (data.session?.user) {
      const user = mapSupabaseUser(data.session.user);
      const profile = await fetchTrustedProfile(data.session, user);
      return profile || buildFallbackProfile(user);
    }
    if (data.user) {
      return buildFallbackProfile(mapSupabaseUser(data.user));
    }
    throw new OppSiftAuthError({
      code: 'auth/unknown',
      message: 'Unable to complete registration.',
    });
  } catch (error) {
    throw mapSupabaseError(error);
  }
}

export async function loginWithEmail(
  email: string,
  password: string,
  rememberMe: boolean,
): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw createMissingConfigError();
  }

  try {
    setRememberMePreference(rememberMe);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw error;
    }
    if (!data.session || !data.user) {
      throw new OppSiftAuthError({
        code: 'auth/unknown',
        message: 'Unable to complete sign in.',
      });
    }
    const user = mapSupabaseUser(data.session.user);
    const profile = await fetchTrustedProfile(data.session, user);
    if (!profile) {
      await supabase.auth.signOut();
      throw new OppSiftAuthError({
        code: 'auth/profile-unavailable',
        message:
          'Your OppSift profile is not available yet. Verify your email address or contact support.',
      });
    }
    return profile;
  } catch (error) {
    throw mapSupabaseError(error);
  }
}

export async function resendVerificationEmail(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw createMissingConfigError();
  }
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user || !data.user.email) {
      throw new OppSiftAuthError({
        code: 'auth/no-current-user',
        message: 'Sign in to your account to request a new verification email.',
      });
    }
    const resend = await supabase.auth.resend({
      type: 'signup',
      email: data.user.email,
      options: { emailRedirectTo: emailRedirectUrl('/verify-email') },
    });
    if (resend.error) {
      throw resend.error;
    }
  } catch (error) {
    throw mapSupabaseError(error);
  }
}

export async function refreshEmailVerificationStatus(): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return false;
  }
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return false;
    }
    return Boolean(data.user.email_confirmed_at || data.user.confirmed_at);
  } catch {
    return false;
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw createMissingConfigError();
  }
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: emailRedirectUrl('/forgot-password?mode=reset'),
    });
    if (error) {
      throw error;
    }
  } catch (error) {
    throw mapSupabaseError(error);
  }
}

export async function updatePassword(newPassword: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw createMissingConfigError();
  }
  try {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw error;
    }
    if (!data.user) {
      throw new OppSiftAuthError({
        code: 'auth/unknown',
        message: 'Unable to update the password.',
      });
    }
  } catch (error) {
    throw mapSupabaseError(error);
  }
}

export async function logoutAccount(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return;
  }
  try {
    await supabase.auth.signOut();
  } catch {
    // Signing out is best-effort; local state is cleared by the caller.
  }
}

export function subscribeAuthState(
  onChange: (
    user: AuthUser | null,
    profile: UserProfile | null,
    accessToken: string | null,
  ) => void,
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) {
    onChange(null, null, null);
    return () => {};
  }

  let active = true;
  let sequence = 0;

  const syncSession = async (session: Session | null) => {
    const current = ++sequence;
    if (!session?.user) {
      if (active && current === sequence) {
        onChange(null, null, null);
      }
      return;
    }
    const user = mapSupabaseUser(session.user);
    const profile = await fetchTrustedProfile(session, user);
    if (!active || current !== sequence) return;
    onChange(user, profile, session.access_token);
  };

  void supabase.auth
    .getSession()
    .then(({ data }) => {
      if (active) {
        void syncSession(data.session ?? null);
      }
    })
    .catch(() => {
      if (active) {
        onChange(null, null, null);
      }
    });

  const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
    // Defer Supabase calls outside the listener to avoid auth lock contention.
    setTimeout(() => {
      if (active) {
        void syncSession(session ?? null);
      }
    }, 0);
  });

  return () => {
    active = false;
    listener.subscription.unsubscribe();
  };
}
