import type { CompanyTeamRole } from '../../../src/types/platformExtended';

export interface MembershipContext {
  organizationId: string;
  organizationName?: string;
  teamRole: CompanyTeamRole;
}

export type OrganizationContextResult =
  | {
      ok: true;
      membership?: MembershipContext;
      requiresSelection: boolean;
    }
  | { ok: false; code: 'membership_forbidden' };

/**
 * Resolves an organization context only from the caller's active DB-loaded
 * memberships. A requested organization is accepted only if it is present in
 * that list. With multiple memberships and no request, the caller must choose
 * deliberately; no row is picked by database order.
 */
export function selectOrganizationContext(
  memberships: MembershipContext[],
  requestedOrganizationId?: string | null,
): OrganizationContextResult {
  const requestProvided =
    requestedOrganizationId !== undefined && requestedOrganizationId !== null;

  if (requestProvided) {
    const requested = String(requestedOrganizationId).trim();
    if (!requested) return { ok: false, code: 'membership_forbidden' };
    const match = memberships.find((membership) => membership.organizationId === requested);
    if (!match) return { ok: false, code: 'membership_forbidden' };
    return { ok: true, membership: match, requiresSelection: false };
  }

  if (memberships.length === 1) {
    return { ok: true, membership: memberships[0], requiresSelection: false };
  }

  return {
    ok: true,
    membership: undefined,
    requiresSelection: memberships.length > 1,
  };
}
