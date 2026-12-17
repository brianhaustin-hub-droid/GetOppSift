import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { CompanyTeamRole, PlatformAccountRole } from '../../src/types/platformExtended';
import { getPreviewSigningSecret, isPreviewAuthEnabled } from '../env';
import type { RequestWithContext } from './security';

export interface OrganizationMembershipClaim {
  organizationId: string;
  organizationName?: string;
  teamRole: CompanyTeamRole;
}

export interface VerifiedSessionClaims {
  uid: string;
  email: string;
  displayName: string;
  role: PlatformAccountRole;
  countryCode: string;
  organizationId?: string;
  organizationName?: string;
  teamRole?: CompanyTeamRole;
  organizationMemberships?: OrganizationMembershipClaim[];
  isPreviewAccount: boolean;
  exp: number;
  authSource?: 'preview' | 'supabase';
}

export interface AuthFailure {
  status: number;
  code: string;
  message: string;
}

export interface AuthenticatedRequest extends RequestWithContext {
  auth?: VerifiedSessionClaims;
  authFailure?: AuthFailure;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLength), 'base64');
}

export function issueSessionToken(
  claims: Omit<VerifiedSessionClaims, 'exp'>,
  ttlSeconds = 60 * 60 * 8,
): string {
  const signingSecret = getPreviewSigningSecret();
  if (!isPreviewAuthEnabled() || !signingSecret) {
    throw new Error('Preview authentication is disabled in this environment.');
  }
  if (!claims.isPreviewAccount) {
    throw new Error('Only development preview accounts can receive preview tokens.');
  }
  const payload: VerifiedSessionClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedHeader = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'OSPT' }));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', signingSecret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();
  return `${encodedHeader}.${encodedPayload}.${base64UrlEncode(signature)}`;
}

export function verifySessionToken(token: string): VerifiedSessionClaims | null {
  const signingSecret = getPreviewSigningSecret();
  if (!isPreviewAuthEnabled() || !signingSecret) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, sigPart] = parts;
  if (!headerPart || !payloadPart || !sigPart) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', signingSecret)
      .update(`${headerPart}.${payloadPart}`)
      .digest();
    const actualSig = base64UrlDecode(sigPart);

    if (
      expectedSig.length !== actualSig.length ||
      !crypto.timingSafeEqual(expectedSig, actualSig)
    ) {
      return null;
    }

    const parsed = JSON.parse(
      base64UrlDecode(payloadPart).toString('utf8'),
    ) as VerifiedSessionClaims;

    if (!parsed || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!parsed.isPreviewAccount) return null;

    return parsed;
  } catch {
    return null;
  }
}

export function attachOptionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const claims = verifySessionToken(token);
    if (claims) {
      req.auth = claims;
    }
  }
  next();
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (req.authFailure) {
    res.status(req.authFailure.status).json({
      ok: false,
      requestId: req.requestId,
      error: { code: req.authFailure.code, message: req.authFailure.message },
    });
    return;
  }
  if (!req.auth) {
    res.status(401).json({
      ok: false,
      requestId: req.requestId,
      error: {
        code: 'unauthorized',
        message: 'Authentication required to access this workspace resource.',
      },
    });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: PlatformAccountRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({
        ok: false,
        requestId: req.requestId,
        error: { code: 'unauthorized', message: 'Authentication required.' },
      });
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        ok: false,
        requestId: req.requestId,
        error: {
          code: 'forbidden',
          message: 'Your current account role does not permit this operation.',
        },
      });
      return;
    }
    next();
  };
}

export function requireCompanyPermission(
  allowedTeamRoles: CompanyTeamRole[],
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({
        ok: false,
        requestId: req.requestId,
        error: { code: 'unauthorized', message: 'Authentication required.' },
      });
      return;
    }
    if (req.auth.role === 'admin') {
      next();
      return;
    }
    if (req.auth.role !== 'company' || !req.auth.organizationId) {
      const needsOrganizationSelection =
        req.auth.role === 'company' &&
        (req.auth.organizationMemberships?.length || 0) > 1;
      res.status(403).json({
        ok: false,
        requestId: req.requestId,
        error: {
          code: needsOrganizationSelection
            ? 'organization_context_required'
            : 'forbidden_tenant',
          message: needsOrganizationSelection
            ? 'Select one of your authorized organizations for this request.'
            : 'Organization membership required.',
        },
      });
      return;
    }
    const teamRole = req.auth.teamRole || 'viewer';
    if (!allowedTeamRoles.includes(teamRole)) {
      res.status(403).json({
        ok: false,
        requestId: req.requestId,
        error: {
          code: 'forbidden_team_role',
          message: `Role "${teamRole}" does not permit this organization action.`,
        },
      });
      return;
    }
    next();
  };
}
