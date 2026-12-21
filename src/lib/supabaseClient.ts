import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnvConfig {
  supabaseUrl: string;
  supabasePublishableKey: string;
}

export interface SupabaseEnvProblem {
  key: string;
  message: string;
}

export interface SupabaseEnvStatus {
  configured: boolean;
  missingKeys: string[];
  invalidKeys: SupabaseEnvProblem[];
}

const PUBLISHABLE_KEY_PREFIX = 'sb_publishable_';
const SECRET_KEY_PREFIX = 'sb_secret_';
const PLACEHOLDER_PATTERN = /^(your_|<|replace|placeholder|example|change[_ -]?me)/i;
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const REMEMBER_ME_KEY = 'oppsift_remember_me';
const LEGACY_SUPABASE_URL_KEY = 'oppsift_supabase_url';
const LEGACY_SUPABASE_KEY_KEY = 'oppsift_supabase_key';

function cleanEnvValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Browser configuration for Supabase Auth. Only browser-safe VITE_ variables
 * are read. Server secret keys can never reach this code.
 */
export function readSupabaseEnvConfig(): SupabaseEnvConfig {
  return {
    supabaseUrl: cleanEnvValue(import.meta.env.VITE_SUPABASE_URL),
    supabasePublishableKey: cleanEnvValue(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY),
  };
}

export function getSupabaseEnvStatus(): SupabaseEnvStatus {
  const cfg = readSupabaseEnvConfig();
  const missingKeys: string[] = [];
  const invalidKeys: SupabaseEnvProblem[] = [];

  if (!cfg.supabaseUrl) {
    missingKeys.push('VITE_SUPABASE_URL');
  } else {
    try {
      const parsed = new URL(cfg.supabaseUrl);
      const isLocalHttp =
        parsed.protocol === 'http:' && LOCAL_HOSTNAMES.has(parsed.hostname.toLowerCase());
      const hasPathOrQuery =
        (parsed.pathname && parsed.pathname !== '/') ||
        Boolean(parsed.search) ||
        Boolean(parsed.hash);
      if (parsed.username || parsed.password) {
        invalidKeys.push({
          key: 'VITE_SUPABASE_URL',
          message: 'VITE_SUPABASE_URL must not contain embedded credentials.',
        });
      } else if (parsed.protocol !== 'https:' && !isLocalHttp) {
        invalidKeys.push({
          key: 'VITE_SUPABASE_URL',
          message: 'VITE_SUPABASE_URL must use https://.',
        });
      } else if (hasPathOrQuery) {
        invalidKeys.push({
          key: 'VITE_SUPABASE_URL',
          message: 'VITE_SUPABASE_URL must be the project origin without a path or query.',
        });
      }
    } catch {
      invalidKeys.push({
        key: 'VITE_SUPABASE_URL',
        message: 'VITE_SUPABASE_URL is not a valid URL.',
      });
    }
  }

  const key = cfg.supabasePublishableKey;
  if (!key) {
    missingKeys.push('VITE_SUPABASE_PUBLISHABLE_KEY');
  } else if (PLACEHOLDER_PATTERN.test(key)) {
    invalidKeys.push({
      key: 'VITE_SUPABASE_PUBLISHABLE_KEY',
      message: 'VITE_SUPABASE_PUBLISHABLE_KEY still holds a placeholder value.',
    });
  } else if (key.startsWith(SECRET_KEY_PREFIX)) {
    invalidKeys.push({
      key: 'VITE_SUPABASE_PUBLISHABLE_KEY',
      message: 'VITE_SUPABASE_PUBLISHABLE_KEY must never hold a secret key.',
    });
  } else if (!key.startsWith(PUBLISHABLE_KEY_PREFIX)) {
    invalidKeys.push({
      key: 'VITE_SUPABASE_PUBLISHABLE_KEY',
      message: 'VITE_SUPABASE_PUBLISHABLE_KEY must be a publishable key (sb_publishable_...).',
    });
  } else if (key.length < 24) {
    invalidKeys.push({
      key: 'VITE_SUPABASE_PUBLISHABLE_KEY',
      message: 'VITE_SUPABASE_PUBLISHABLE_KEY is too short to be a valid publishable key.',
    });
  }

  return {
    configured: missingKeys.length === 0 && invalidKeys.length === 0,
    missingKeys,
    invalidKeys,
  };
}

export function getMissingSupabaseEnvKeys(): string[] {
  return getSupabaseEnvStatus().missingKeys;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnvStatus().configured;
}

/**
 * "Remember me" controls whether the Supabase Auth session is stored in
 * localStorage (persists across browser restarts) or sessionStorage (cleared
 * when the browser session ends). Only a boolean preference is kept.
 */
export function setRememberMePreference(remember: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REMEMBER_ME_KEY, remember ? 'true' : 'false');
  } catch {
    // Storage can be blocked in private browsing; default behaviour applies.
  }
}

function prefersLocalSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(REMEMBER_ME_KEY) !== 'false';
  } catch {
    return false;
  }
}

const browserAuthStorage = {
  getItem(key: string): string | null {
    if (typeof window === 'undefined') return null;
    try {
      const store = prefersLocalSession() ? window.localStorage : window.sessionStorage;
      return store.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    if (typeof window === 'undefined') return;
    try {
      if (prefersLocalSession()) {
        window.localStorage.setItem(key, value);
        window.sessionStorage.removeItem(key);
      } else {
        window.sessionStorage.setItem(key, value);
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage quota or privacy mode failures.
    }
  },
  removeItem(key: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore storage failures.
    }
  },
};

/**
 * Removes credentials that older builds allowed users to paste into browser
 * storage. The app now reads only environment configuration.
 */
export function clearLegacySupabaseOverrides(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_SUPABASE_URL_KEY);
    window.localStorage.removeItem(LEGACY_SUPABASE_KEY_KEY);
  } catch {
    // Ignore storage failures.
  }
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  if (!cachedClient) {
    clearLegacySupabaseOverrides();
    const cfg = readSupabaseEnvConfig();
    try {
      cachedClient = createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: browserAuthStorage,
        },
      });
    } catch {
      cachedClient = null;
      return null;
    }
  }

  return cachedClient;
}
