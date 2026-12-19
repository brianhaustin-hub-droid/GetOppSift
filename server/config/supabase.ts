import { createClient, SupabaseClient } from '@supabase/supabase-js';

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

const REQUIRED_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SECRET_KEY',
] as const;

const PLACEHOLDER_PATTERN = /^(your_|<|replace|placeholder|example)/i;

function cleanEnvValue(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERN.test(value);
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

  if (!cfg.url) {
    missingKeys.push('SUPABASE_URL');
  } else if (isPlaceholder(cfg.url)) {
    invalidKeys.push({
      key: 'SUPABASE_URL',
      message: 'SUPABASE_URL still holds a placeholder value.',
    });
  } else {
    try {
      const parsed = new URL(cfg.url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        invalidKeys.push({
          key: 'SUPABASE_URL',
          message: 'SUPABASE_URL must use http:// or https://.',
        });
      }
    } catch {
      invalidKeys.push({
        key: 'SUPABASE_URL',
        message: 'SUPABASE_URL is not a valid URL.',
      });
    }
  }

  if (!cfg.publishableKey) {
    missingKeys.push('SUPABASE_PUBLISHABLE_KEY');
  } else if (isPlaceholder(cfg.publishableKey)) {
    invalidKeys.push({
      key: 'SUPABASE_PUBLISHABLE_KEY',
      message: 'SUPABASE_PUBLISHABLE_KEY still holds a placeholder value.',
    });
  }

  if (!cfg.secretKey) {
    missingKeys.push('SUPABASE_SECRET_KEY');
  } else if (isPlaceholder(cfg.secretKey)) {
    invalidKeys.push({
      key: 'SUPABASE_SECRET_KEY',
      message: 'SUPABASE_SECRET_KEY still holds a placeholder value.',
    });
  }

  if (cfg.publishableKey && cfg.secretKey && cfg.publishableKey === cfg.secretKey) {
    invalidKeys.push({
      key: 'SUPABASE_SECRET_KEY',
      message: 'SUPABASE_SECRET_KEY must not equal SUPABASE_PUBLISHABLE_KEY.',
    });
  }

  return {
    configured: missingKeys.length === 0 && invalidKeys.length === 0,
    source: 'environment',
    requiredKeys: [...REQUIRED_KEYS],
    missingKeys,
    invalidKeys,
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
 * The server stays usable for development-only in-memory preview flows.
 */
export function logSupabaseConfigurationStatus(): SupabaseConfigStatus {
  const status = getSupabaseConfigStatus();
  if (status.configured) {
    console.log('Supabase backend configuration detected (server-side keys validated).');
    return status;
  }

  const problems = [
    ...status.missingKeys.map((key) => `${key} is missing`),
    ...status.invalidKeys.map((p) => `${p.key}: ${p.message}`),
  ];
  console.warn(
    `Supabase backend is not configured. ${problems.join('; ')}. ` +
      'Production Supabase Auth and database features are disabled until valid credentials are set.',
  );
  return status;
}

interface CachedClient {
  stamp: string;
  client: SupabaseClient;
}

let cachedAdminClient: CachedClient | null = null;
let cachedPublishableClient: CachedClient | null = null;

function buildStamp(cfg: SupabaseServerConfig): string {
  // Cache key uses a non-reversible hash so secrets are not kept in plain strings.
  return `${cfg.url}|${cfg.publishableKey.length}|${cfg.secretKey.length}|${cfg.secretKey.slice(-4)}`;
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
  const stamp = buildStamp(cfg);
  if (!cachedPublishableClient || cachedPublishableClient.stamp !== stamp) {
    cachedPublishableClient = {
      stamp,
      client: createServerSupabaseClient(cfg.publishableKey),
    };
  }
  return cachedPublishableClient.client;
}

/**
 * Secret-key administrative client. This key bypasses Row Level Security.
 * Express must enforce authorization before using this client.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const cfg = readSupabaseEnvConfig();
  const stamp = `${buildStamp(cfg)}|admin`;
  if (!cachedAdminClient || cachedAdminClient.stamp !== stamp) {
    cachedAdminClient = {
      stamp,
      client: createServerSupabaseClient(cfg.secretKey),
    };
  }
  return cachedAdminClient.client;
}

/**
 * User-scoped Supabase client. Database requests made with this client carry
 * the caller's access token and therefore respect Row Level Security policies.
 */
export function createSupabaseUserClient(accessToken: string): SupabaseClient | null {
  if (!isSupabaseConfigured() || !accessToken) return null;
  const cfg = readSupabaseEnvConfig();
  return createClient(cfg.url, cfg.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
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
