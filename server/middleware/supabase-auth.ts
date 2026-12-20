import type { NextFunction, Response } from 'express';
import {
  verifySessionToken,
  type AuthenticatedRequest,
  type VerifiedSessionClaims,
} from './auth';
import {
  resolveSupabaseIdentity,
  verifySupabaseAccessToken,
} from '../services/supabase/supabaseAuthService';
import { selectOrganizationContext } from '../services/supabase/membershipContext';

function isPreviewTokenFormat(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const header = parts[0].replace(/-/g, '+').replace(/_/g, '/');
    const padded = header + '='.repeat((4 - (header.length % 4)) % 4);
    const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as {
      typ?: unknown;
    };
    return parsed.typ === 'OSPT';
  } catch {
    return false;
  }
}

/**
 * Attaches verified authentication claims to the request.
 *
 * - Development preview tokens (typ "OSPT") use the local preview signer and
 *   are rejected in production by verifySessionToken.
 * - All other Bearer tokens are treated as Supabase Auth access tokens and are
 *   verified with Supabase before trusted roles are loaded from the database.
 *
 * Invalid, expired, or unverifiable tokens set req.authFailure so protected
 * routes reject them with a precise 401/403 response.
 */
export async function attachAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    req.authFailure = {
      status: 401,
      code: 'missing_token',
      message: 'Authorization bearer token is empty.',
    };
    next();
    return;
  }

  if (isPreviewTokenFormat(token)) {
    const claims = verifySessionToken(token);
    if (!claims) {
      req.authFailure = {
        status: 401,
        code: 'invalid_token',
        message: 'The session token is invalid or has expired.',
      };
      next();
      return;
    }
    req.auth = { ...claims, authSource: 'preview' };
    next();
    return;
  }

  try {
    const verification = await verifySupabaseAccessToken(token);
    if (!verification.ok) {
      if (verification.code === 'supabase_not_configured') {
        req.authFailure = {
          status: 503,
          code: 'supabase_not_configured',
          message: 'Supabase authentication is not configured on this server.',
        };
      } else {
        req.authFailure = {
          status: 401,
          code: verification.code,
          message:
            verification.code === 'expired_token'
              ? 'The Supabase access token has expired.'
              : 'The Supabase access token is invalid.',
        };
      }
      next();
      return;
    }

    const identity = await resolveSupabaseIdentity(verification.user.id);
    if (!identity.ok) {
      if (identity.code === 'profile_not_found') {
        req.authFailure = {
          status: 403,
          code: 'profile_not_provisioned',
          message: 'No OppSift application profile is provisioned for this account.',
        };
      } else if (identity.code === 'preview_account_forbidden') {
        req.authFailure = {
          status: 403,
          code: 'preview_account_forbidden',
          message: 'Development preview accounts cannot authenticate through Supabase Auth.',
        };
      } else if (identity.code === 'account_suspended') {
        req.authFailure = {
          status: 403,
          code: 'account_suspended',
          message: 'This account is suspended and cannot access the platform.',
        };
      } else {
        req.authFailure = {
          status: 503,
          code: 'identity_lookup_failed',
          message: 'Unable to load application permissions from the database.',
        };
      }
      next();
      return;
    }

    const membershipHeader = req.headers['x-oppsift-organization-id'];
    let selectedClaims: Omit<VerifiedSessionClaims, 'exp' | 'authSource'> = {
      ...identity.claims,
    };

    if (membershipHeader !== undefined) {
      const requestedOrganizationId = Array.isArray(membershipHeader)
        ? ''
        : membershipHeader;
      const selection = selectOrganizationContext(
        identity.claims.organizationMemberships || [],
        requestedOrganizationId,
      );
      if (!selection.ok || !selection.membership) {
        req.authFailure = {
          status: 403,
          code: 'organization_membership_forbidden',
          message: 'You are not an active member of the requested organization.',
        };
        next();
        return;
      }
      selectedClaims = {
        ...selectedClaims,
        organizationId: selection.membership.organizationId,
        organizationName: selection.membership.organizationName,
        teamRole: selection.membership.teamRole,
      };
    }

    req.auth = { ...selectedClaims, exp: 0, authSource: 'supabase' };
    next();
  } catch {
    req.authFailure = {
      status: 503,
      code: 'authentication_unavailable',
      message: 'Authentication verification is temporarily unavailable.',
    };
    next();
  }
}
