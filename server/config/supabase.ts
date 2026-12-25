import crypto from 'node:crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { IS_PROD } from '../env';

/**
 * Server-only Supabase configuration.
 *
 * Required server environment variables:
 * - SUPABASE_URL
 * - SUPABASE_PUBLISHABLE_KEY
 * - SUPABASE_SECRET_KEY
 *
 * The secret key bypasses Row Level Security. It must never be exposed to the
 * browser, logged, or committed. Frontend code must use its own public config
 * (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) and never the server secret key.
 */
export interface SupabaseServerConfig {
  url: string;
  publishableKey: string;
  secretKey: string;
}

export interface SupabaseConfigProblem {
  key: string;
  message: string;
}

export interface SupabaseConfigStatus {
  configured: boolean;
  source: 'environment';
  requiredKeys: string[];
  missingKeys: string[];
  invalidKeys: SupabaseConfigProblem[];
}

const PRODUCTION_SUPABASE_PROJECT_REF = 'yelrofltqtqopilosxqt';

/** Staging must never silently use the production Supabase project. */
export function isStagingEnvironment(): boolean {
  const raw = (process.env.OPPSIFT_PLATFORM_ENV || process.env.OPPSIFT_DEPLOY_ENV || process.env.WORKER_ENV || '')
    .trim()
    .toLowerCase();
  return raw === 'staging';
}

export function pointsToProductionSupabase(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === `${PRODUCTION_SUPABASE_PROJECT_REF}.supabase.co`;
  } catch {
    return false;
  }
}

const REQUIRED_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SECRET_KEY',
] as const;

const PLACEHOLDER_PATTERN =
  /^(your_|<|replace|placeholder|example|change[_ -]?me)/i;

function cleanEnvValue(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERN.test(value);
}

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '[::1]'
  );
}

function validateSupabaseUrl(url: string, problems: SupabaseConfigProblem[]): void {
  if (!url) {
    problems.push({
      key: 'SUPABASE_URL',
      message: 'SUPABASE_URL is missing.',
    });
    return;
  }
  if (isPlaceholder(url)) {
    problems.push({
      key: 'SUPABASE_URL',
      message: 'SUPABASE_URL still holds a placeholder value.',
    });
    return;
  }
  if (/\s/.test(url)) {
    problems.push({
      key: 'SUPABASE_URL',
      message: 'SUPABASE_URL must not contain whitespace.',
    });
    return;
  }

  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) {
      problems.push({
        key: 'SUPABASE_URL',
        message: 'SUPABASE_URL must not contain embedded credentials.',
      });
      return;
    }
    if (parsed.protocol === 'https:') {
      // Allowed.
    } else if (parsed.protocol === 'http:') {
      if (IS_PROD || !isLocalHostname(parsed.hostname)) {
        problems.push({
          key: 'SUPABASE_URL',
          message:
            'SUPABASE_URL must use https://. http:// is allowed only for localhost in non-production environments.',
        });
        return;
      }
    } else {
      problems.push({
        key: 'SUPABASE_URL',
        message: 'SUPABASE_URL must use https://.',
      });
      return;
    }
    if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) {
      problems.push({
        key: 'SUPABASE_URL',
        message: 'SUPABASE_URL must be the project origin without a path, query or fragment.',
      });
    }
  } catch {
    problems.push({
      key: 'SUPABASE_URL',
      message: 'SUPABASE_URL is not a valid URL.',
    });
  }
}

function validateKey(
  value: string,
  keyName: string,
  expectedPrefix: string,
  problems: SupabaseConfigProblem[],
): void {
  if (!value) {
    problems.push({
      key: keyName,
      message: `${keyName} is missing.`,
    });
    return;
  }
  if (isPlaceholder(value)) {
    problems.push({
      key: keyName,
      message: `${keyName} still holds a placeholder value.`,
    });
    return;
  }
  if (!value.startsWith(expectedPrefix)) {
    problems.push({
      key: keyName,
      message: `${keyName} must be a Supabase key that starts with ${expectedPrefix}.`,
    });
    return;
  }
  if (value.length < 24) {
    problems.push({
      key: keyName,
      message: `${keyName} is too short to be a valid Supabase key.`,
    });
  }
}

export function readSupabaseEnvConfig(): SupabaseServerConfig {
  return {
    url: cleanEnvValue(process.env.SUPABASE_URL),
    publishableKey: cleanEnvValue(process.env.SUPABASE_PUBLISHABLE_KEY),
    secretKey: cleanEnvValue(process.env.SUPABASE_SECRET_KEY),
  };
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const cfg = readSupabaseEnvConfig();
  const missingKeys: string[] = [];
  const invalidKeys: SupabaseConfigProblem[] = [];

  validateSupabaseUrl(cfg.url, invalidKeys);
  if (!cfg.url) missingKeys.push('SUPABASE_URL');
  if (isStagingEnvironment() && cfg.url && pointsToProductionSupabase(cfg.url)) {
    invalidKeys.push({
      key: 'SUPABASE_URL',
      message: 'Staging must not use the production Supabase project (fail closed).',
    });
  }

  validateKey(
    cfg.publishableKey,
    'SUPABASE_PUBLISHABLE_KEY',
    'sb_publishable_',
    invalidKeys,
  );
  if (!cfg.publishableKey) missingKeys.push('SUPABASE_PUBLISHABLE_KEY');

  validateKey(cfg.secretKey, 'SUPABASE_SECRET_KEY', 'sb_secret_', invalidKeys);
  if (!cfg.secretKey) missingKeys.push('SUPABASE_SECRET_KEY');

  if (cfg.publishableKey && cfg.secretKey && cfg.publishableKey === cfg.secretKey) {
    invalidKeys.push({
      key: 'SUPABASE_SECRET_KEY',
      message: 'SUPABASE_SECRET_KEY must not equal SUPABASE_PUBLISHABLE_KEY.',
    });
  }

  // A missing key produces both a missing and an invalid entry above; report
  // missing keys only once.
  const dedupedInvalid = invalidKeys.filter(
    (problem) => !problem.message.endsWith(' is missing.'),
  );

  return {
    configured: missingKeys.length === 0 && dedupedInvalid.length === 0,
    source: 'environment',
    requiredKeys: [...REQUIRED_KEYS],
    missingKeys,
    invalidKeys: dedupedInvalid,
  };
}

export function getMissingSupabaseEnvKeys(): string[] {
  return getSupabaseConfigStatus().missingKeys;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfigStatus().configured;
}

/**
 * Log a clear, secret-free configuration warning at server startup.
 * Configuration presence does not prove live connectivity or valid remote keys.
 */
export function logSupabaseConfigurationStatus(): SupabaseConfigStatus {
  const status = getSupabaseConfigStatus();
  if (status.configured) {
    console.log(
      'Supabase backend configuration is present and syntactically valid. ' +
        'Connectivity and remote key validity are not tested by this check.',
    );
    return status;
  }

  const problems = [
    ...status.missingKeys.map((key) => `${key} is missing`),
    ...status.invalidKeys.map((p) => `${p.key}: ${p.message}`),
  ];
  console.warn(
    `Supabase backend is not configured. ${problems.join('; ')}. ` +
      'Supabase Auth and database features are disabled until valid credentials are set.',
  );
  return status;
}

interface CachedClient {
  fingerprint: string;
  client: SupabaseClient;
}

let cachedAdminClient: CachedClient | null = null;
let cachedPublishableClient: CachedClient | null = null;

function fingerprintFor(url: string, key: string): string {
  // Keep only a SHA-256 fingerprint in the cache metadata. Never include key
  // fragments, lengths or suffixes in a stamp.
  return crypto.createHash('sha256').update(`${url}\n${key}`).digest('hex');
}

function createServerSupabaseClient(key: string): SupabaseClient {
  const cfg = readSupabaseEnvConfig();
  return createClient(cfg.url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'X-OppSift-Client': 'express-server',
      },
    },
  });
}

/**
 * Publishable-key server client. Used to verify Supabase Auth access tokens.
 * This client is bound to the publishable key and is not privileged.
 */
export function getSupabasePublishableServerClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const cfg = readSupabaseEnvConfig();
  const fingerprint = fingerprintFor(cfg.url, cfg.publishableKey);
  if (!cachedPublishableClient || cachedPublishableClient.fingerprint !== fingerprint) {
    cachedPublishableClient = {
      fingerprint,
      client: createServerSupabaseClient(cfg.publishableKey),
    };
  }
  return cachedPublishableClient.client;
}

/**
 * Secret-key administrative client. This key bypasses Row Level Security.
 * Express must enforce authentication and authorization before using this
 * client. It must never be used with a browser-provided token or role.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const cfg = readSupabaseEnvConfig();
  const fingerprint = fingerprintFor(cfg.url, cfg.secretKey);
  if (!cachedAdminClient || cachedAdminClient.fingerprint !== fingerprint) {
    cachedAdminClient = {
      fingerprint,
      client: createServerSupabaseClient(cfg.secretKey),
    };
  }
  return cachedAdminClient.client;
}

/**
 * User-scoped Supabase client. Database requests made with this client carry
 * the caller's Supabase access token (through the custom accessToken provider)
 * and use only the publishable key, so Row Level Security evaluates requests
 * as that authenticated user. It never uses the server secret key.
 */
export function createSupabaseUserClient(accessToken: string): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const token = typeof accessToken === 'string' ? accessToken.trim() : '';
  if (!token || /[\r\n\s]/.test(token) || !/^[A-Za-z0-9._~+/=-]+$/.test(token)) {
    return null;
  }

  const cfg = readSupabaseEnvConfig();
  return createClient(cfg.url, cfg.publishableKey, {
    // supabase-js uses this provider for PostgREST Authorization headers.
    // Using it also blocks accidental use of this client's auth namespace.
    accessToken: async () => token,
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'X-OppSift-Client': 'express-server-user-scoped',
      },
    },
  });
}

/** Test helper: clear cached clients after environment changes. */
export function resetSupabaseClientCacheForTests(): void {
  cachedAdminClient = null;
  cachedPublishableClient = null;
}
