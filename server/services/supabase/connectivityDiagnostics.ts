import {
  getSupabaseAdminClient,
  getSupabaseConfigStatus,
  readSupabaseEnvConfig,
  type SupabaseConfigProblem,
} from '../../config/supabase';

/**
 * Read-only Supabase staging connectivity diagnostics.
 *
 * This module reuses the existing server Supabase configuration and client
 * architecture. It never mutates records, never logs credentials, and never
 * treats environment variable presence alone as proof of connectivity.
 */

export const REQUIRED_SCHEMA_TABLES = [
  'app_users',
  'user_roles',
  'contributor_profiles',
  'organizations',
  'organization_members',
  'company_projects',
] as const;

export type SupabaseConnectivityStatus =
  | 'credentials_missing'
  | 'credentials_invalid'
  | 'endpoint_unreachable'
  | 'authentication_unreachable'
  | 'database_schema_not_installed'
  | 'database_access_unverified'
  | 'connected';

export interface ConnectivityAdminError {
  code?: string | null;
  message?: string | null;
  status?: number | null;
}

/**
 * Minimal structural type for the existing secret-key Supabase client. The
 * diagnostic calls only `select('*').limit(0)` (a read with no rows requested).
 */
export interface ConnectivityAdminClient {
  from(table: string): {
    select(columns: string): {
      limit(count: number): PromiseLike<{ error: ConnectivityAdminError | null }>;
    };
  };
}

export interface ConnectivityCheckOptions {
  /** Injectable fetch for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** Network timeout for the auth health request, in milliseconds. */
  timeoutMs?: number;
  /**
   * Injectable admin client for tests. Omit to use the existing lazy server
   * admin client. Pass null to simulate an unavailable client.
   */
  adminClient?: ConnectivityAdminClient | null;
}

export interface SupabaseConnectivityReport {
  checkedAt: string;
  target: 'configured-supabase-project';
  readOnly: true;
  liveUserAuthenticationTested: false;
  credentials: {
    configured: boolean;
    requiredKeys: string[];
    missingKeys: string[];
    invalidKeys: SupabaseConfigProblem[];
  };
  endpointReachable: boolean;
  endpointHttpStatus: number | null;
  authenticationServiceReachable: boolean;
  databaseSchemaInstalled: boolean | null;
  databaseAccessVerified: boolean | null;
  checkedTables: string[];
  status: SupabaseConnectivityStatus;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHealthyAuthPayload(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.name === 'string' ||
    typeof value.version === 'string' ||
    typeof value.description === 'string'
  );
}

function isMissingTableError(error: ConnectivityAdminError): boolean {
  const code = typeof error.code === 'string' ? error.code : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    error.status === 404
  );
}

async function checkAuthHealth(
  url: string,
  publishableKey: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<{
  endpointReachable: boolean;
  endpointHttpStatus: number | null;
  authenticationServiceReachable: boolean;
}> {
  const baseUrl = url.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(`${baseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: {
        apikey: publishableKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (response.status !== 200) {
      return {
        endpointReachable: true,
        endpointHttpStatus: response.status,
        authenticationServiceReachable: false,
      };
    }

    let healthyPayload = false;
    try {
      const body = (await response.json()) as unknown;
      healthyPayload = isHealthyAuthPayload(body);
    } catch {
      healthyPayload = false;
    }

    return {
      endpointReachable: true,
      endpointHttpStatus: response.status,
      authenticationServiceReachable: healthyPayload,
    };
  } catch {
    return {
      endpointReachable: false,
      endpointHttpStatus: null,
      authenticationServiceReachable: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function checkSchemaAndDatabaseAccess(
  admin: ConnectivityAdminClient | null,
): Promise<{
  databaseSchemaInstalled: boolean | null;
  databaseAccessVerified: boolean | null;
  status: SupabaseConnectivityStatus;
}> {
  if (!admin) {
    return {
      databaseSchemaInstalled: null,
      databaseAccessVerified: false,
      status: 'database_access_unverified',
    };
  }

  let allTablesPresent = true;

  for (const table of REQUIRED_SCHEMA_TABLES) {
    try {
      const { error } = await admin.from(table).select('*').limit(0);
      if (!error) continue;
      if (isMissingTableError(error)) {
        allTablesPresent = false;
        continue;
      }
      // Authentication, permission, network or unexpected PostgREST errors
      // mean database access itself could not be verified.
      return {
        databaseSchemaInstalled: null,
        databaseAccessVerified: false,
        status: 'database_access_unverified',
      };
    } catch {
      return {
        databaseSchemaInstalled: null,
        databaseAccessVerified: false,
        status: 'database_access_unverified',
      };
    }
  }

  if (!allTablesPresent) {
    return {
      databaseSchemaInstalled: false,
      databaseAccessVerified: false,
      status: 'database_schema_not_installed',
    };
  }

  return {
    databaseSchemaInstalled: true,
    databaseAccessVerified: true,
    status: 'connected',
  };
}

/**
 * Perform a safe, read-only connectivity check against the configured Supabase
 * project. No rows are created, changed or deleted. Only safe diagnostic state
 * and HTTP status are returned; credentials never enter the report.
 */
export async function checkSupabaseConnectivity(
  options: ConnectivityCheckOptions = {},
): Promise<SupabaseConnectivityReport> {
  const configStatus = getSupabaseConfigStatus();
  const baseReport = {
    checkedAt: new Date().toISOString(),
    target: 'configured-supabase-project' as const,
    readOnly: true as const,
    liveUserAuthenticationTested: false as const,
    credentials: {
      configured: configStatus.configured,
      requiredKeys: configStatus.requiredKeys,
      missingKeys: configStatus.missingKeys,
      invalidKeys: configStatus.invalidKeys,
    },
    checkedTables: [...REQUIRED_SCHEMA_TABLES],
  };

  if (configStatus.missingKeys.length > 0) {
    return {
      ...baseReport,
      endpointReachable: false,
      endpointHttpStatus: null,
      authenticationServiceReachable: false,
      databaseSchemaInstalled: null,
      databaseAccessVerified: null,
      status: 'credentials_missing',
    };
  }

  if (!configStatus.configured) {
    return {
      ...baseReport,
      endpointReachable: false,
      endpointHttpStatus: null,
      authenticationServiceReachable: false,
      databaseSchemaInstalled: null,
      databaseAccessVerified: null,
      status: 'credentials_invalid',
    };
  }

  const cfg = readSupabaseEnvConfig();
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10000;

  const health = await checkAuthHealth(
    cfg.url,
    cfg.publishableKey,
    fetchImpl,
    timeoutMs,
  );

  if (!health.endpointReachable) {
    return {
      ...baseReport,
      endpointReachable: false,
      endpointHttpStatus: null,
      authenticationServiceReachable: false,
      databaseSchemaInstalled: null,
      databaseAccessVerified: null,
      status: 'endpoint_unreachable',
    };
  }

  if (!health.authenticationServiceReachable) {
    return {
      ...baseReport,
      endpointReachable: true,
      endpointHttpStatus: health.endpointHttpStatus,
      authenticationServiceReachable: false,
      databaseSchemaInstalled: null,
      databaseAccessVerified: null,
      status: 'authentication_unreachable',
    };
  }

  const admin =
    'adminClient' in options
      ? options.adminClient ?? null
      : (getSupabaseAdminClient() as unknown as ConnectivityAdminClient | null);

  const database = await checkSchemaAndDatabaseAccess(admin);

  return {
    ...baseReport,
    endpointReachable: true,
    endpointHttpStatus: health.endpointHttpStatus,
    authenticationServiceReachable: true,
    databaseSchemaInstalled: database.databaseSchemaInstalled,
    databaseAccessVerified: database.databaseAccessVerified,
    status: database.status,
  };
}
