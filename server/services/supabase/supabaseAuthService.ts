import type { User } from '@supabase/supabase-js';
import {
  getSupabasePublishableServerClient,
  isSupabaseConfigured,
} from '../../config/supabase';
import {
  loadTrustedIdentity,
  resolveAccountRole,
  type TrustedIdentityProfile,
} from '../../repositories/supabaseIdentityRepository';
import type { VerifiedSessionClaims } from '../../middleware/auth';

export type SupabaseTokenCheck =
  | { ok: true; user: User }
  | { ok: false; code: 'supabase_not_configured' | 'expired_token' | 'invalid_token' };

export type SupabaseIdentityResult =
  | { ok: true; claims: Omit<VerifiedSessionClaims, 'exp' | 'authSource'> }
  | {
      ok: false;
      code:
        | 'profile_not_found'
        | 'preview_account_forbidden'
        | 'account_suspended'
        | 'identity_lookup_failed';
    };

function readJwtExpiry(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = payload + '='.repeat((4 - (payload.length % 4)) % 4);
    const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as {
      exp?: unknown;
    };
    return typeof parsed.exp === 'number' ? parsed.exp : null;
  } catch {
    return null;
  }
}

export async function verifySupabaseAccessToken(
  accessToken: string,
): Promise<SupabaseTokenCheck> {
  const exp = readJwtExpiry(accessToken);
  if (exp !== null && exp <= Math.floor(Date.now() / 1000)) {
    return { ok: false, code: 'expired_token' };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, code: 'supabase_not_configured' };
  }

  const client = getSupabasePublishableServerClient();
  if (!client) {
    return { ok: false, code: 'supabase_not_configured' };
  }

  try {
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data.user) {
      return { ok: false, code: 'invalid_token' };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, code: 'invalid_token' };
  }
}

function toClaims(
  profile: TrustedIdentityProfile,
  authUserId: string,
): Omit<VerifiedSessionClaims, 'exp' | 'authSource'> {
  return {
    uid: authUserId,
    email: profile.email,
    displayName: profile.displayName,
    role: resolveAccountRole(profile),
    countryCode: profile.countryCode,
    organizationId: profile.accountType === 'company' ? profile.organizationId : undefined,
    organizationName: profile.accountType === 'company' ? profile.organizationName : undefined,
    teamRole: profile.accountType === 'company' ? profile.teamRole : undefined,
    organizationMemberships:
      profile.organizationMemberships.length > 0
        ? profile.organizationMemberships.map((membership) => ({
            organizationId: membership.organizationId,
            organizationName: membership.organizationName,
            teamRole: membership.teamRole,
          }))
        : undefined,
    isPreviewAccount: false,
  };
}

/**
 * Resolves an authenticated Supabase Auth user to trusted application claims.
 */
export async function resolveSupabaseIdentity(
  authUserId: string,
): Promise<SupabaseIdentityResult> {
  const identity = await loadTrustedIdentity(authUserId);
  if (!identity.ok) {
    return { ok: false, code: identity.code };
  }

  // Preview and synthetic accounts are development-only rows and must never
  // become production identities through Supabase Auth.
  if (identity.profile.isPreviewAccount || identity.profile.isSynthetic) {
    return { ok: false, code: 'preview_account_forbidden' };
  }

  if (identity.profile.accountStatus === 'suspended') {
    return { ok: false, code: 'account_suspended' };
  }

  return { ok: true, claims: toClaims(identity.profile, authUserId) };
}
