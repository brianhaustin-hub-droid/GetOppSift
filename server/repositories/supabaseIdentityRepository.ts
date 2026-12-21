import type { CompanyTeamRole, PlatformAccountRole } from '../../src/types/platformExtended';
import { getSupabaseAdminClient } from '../config/supabase';

export interface TrustedOrganizationMembership {
  organizationId: string;
  organizationName?: string;
  teamRole: CompanyTeamRole;
}

export interface TrustedIdentityProfile {
  userId: string;
  email: string;
  displayName: string;
  accountType: 'contributor' | 'company';
  accountStatus: 'active' | 'suspended';
  countryCode: string;
  organizationId?: string;
  organizationName?: string;
  teamRole?: CompanyTeamRole;
  organizationMemberships: TrustedOrganizationMembership[];
  roles: string[];
  isPreviewAccount: boolean;
  isSynthetic: boolean;
}

export type TrustedIdentityResult =
  | { ok: true; profile: TrustedIdentityProfile }
  | { ok: false; code: 'profile_not_found' | 'identity_lookup_failed' };

interface AppUserRow {
  id: string;
  email: string | null;
  display_name: string | null;
  account_type: string | null;
  account_status: string | null;
  country_code: string | null;
  is_preview_account: boolean | null;
  is_synthetic: boolean | null;
}

interface UserRoleRow {
  role: string;
}

interface MembershipRow {
  organization_id: string;
  role: string;
  status: string;
  joined_at: string | null;
  organizations: { name: string | null } | { name: string | null }[] | null;
}

/**
 * Loads the application profile, roles, and organization membership from
 * trusted database records. Never uses browser-supplied values or user-editable
 * auth metadata for authorization decisions.
 */
export async function loadTrustedIdentity(
  authUserId: string,
): Promise<TrustedIdentityResult> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return { ok: false, code: 'identity_lookup_failed' };
  }

  try {
    const { data: userRow, error: userError } = await admin
      .from('app_users')
      .select(
        'id,email,display_name,account_type,account_status,country_code,is_preview_account,is_synthetic',
      )
      .eq('id', authUserId)
      .maybeSingle<AppUserRow>();

    if (userError) {
      return { ok: false, code: 'identity_lookup_failed' };
    }
    if (!userRow) {
      return { ok: false, code: 'profile_not_found' };
    }

    const { data: roleRows, error: roleError } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', authUserId)
      .returns<UserRoleRow[]>();

    if (roleError) {
      return { ok: false, code: 'identity_lookup_failed' };
    }

    // Load every active membership in a deterministic order. Never pick the
    // first database row as an implicit active organization.
    const { data: membershipRows, error: membershipError } = await admin
      .from('organization_members')
      .select('organization_id,role,status,joined_at,organizations(name)')
      .eq('user_id', authUserId)
      .eq('status', 'active')
      .order('joined_at', { ascending: true })
      .order('organization_id', { ascending: true })
      .returns<MembershipRow[]>();

    if (membershipError) {
      return { ok: false, code: 'identity_lookup_failed' };
    }

    const memberships: TrustedOrganizationMembership[] = (membershipRows || []).map((row) => {
      const joinedOrg = row.organizations;
      const organizationName = Array.isArray(joinedOrg)
        ? joinedOrg[0]?.name || undefined
        : joinedOrg?.name || undefined;
      return {
        organizationId: row.organization_id,
        organizationName,
        teamRole: row.role as CompanyTeamRole,
      };
    });

    const singleMembership = memberships.length === 1 ? memberships[0] : undefined;

    return {
      ok: true,
      profile: {
        userId: userRow.id,
        email: userRow.email || '',
        displayName: userRow.display_name || 'OppSift Member',
        accountType: userRow.account_type === 'company' ? 'company' : 'contributor',
        accountStatus: userRow.account_status === 'suspended' ? 'suspended' : 'active',
        countryCode: userRow.country_code || '',
        // A single membership is unambiguous. Multiple memberships require an
        // explicit organization selection validated against this list.
        organizationId: singleMembership?.organizationId,
        organizationName: singleMembership?.organizationName,
        teamRole: singleMembership?.teamRole,
        organizationMemberships: memberships,
        roles: (roleRows || []).map((r) => r.role),
        isPreviewAccount: Boolean(userRow.is_preview_account),
        isSynthetic: Boolean(userRow.is_synthetic),
      },
    };
  } catch {
    return { ok: false, code: 'identity_lookup_failed' };
  }
}

export function resolveAccountRole(profile: TrustedIdentityProfile): PlatformAccountRole {
  if (profile.roles.includes('admin')) return 'admin';
  return profile.accountType;
}
