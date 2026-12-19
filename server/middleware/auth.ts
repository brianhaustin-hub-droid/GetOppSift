import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { CompanyTeamRole, PlatformAccountRole } from '../../src/types/platformExtended';
import { IS_PROD, RequestWithContext } from './security';

export interface VerifiedSessionClaims {
  uid: string;
  email: string;
  displayName: string;
  role: PlatformAccountRole;
  countryCode: string;
  organizationId?: string;
  organizationName?: string;
  teamRole?: CompanyTeamRole;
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

// Ephemeral per-boot signing key for development preview sessions or process-configured secret
const SIGNING_SECRET =
  process.env.SESSION_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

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
  if (IS_PROD && claims.isPreviewAccount) {
    throw new Error('Preview tokens cannot be issued in production.');
  }
  const payload: VerifiedSessionClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedHeader = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'OSPT' }));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();
  return `${encodedHeader}.${encodedPayload}.${base64UrlEncode(signature)}`;
}

export function verifySessionToken(token: string): VerifiedSessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, sigPart] = parts;
  if (!headerPart || !payloadPart || !sigPart) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', SIGNING_SECRET)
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
    if (IS_PROD && parsed.isPreviewAccount) return null;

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
      res.status(403).json({
        ok: false,
        requestId: req.requestId,
        error: {
          code: 'forbidden_tenant',
          message: 'Organization membership required.',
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
