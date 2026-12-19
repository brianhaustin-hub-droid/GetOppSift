import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnvConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export function readSupabaseEnvConfig(): SupabaseEnvConfig {
  // Check localStorage first for dynamic user config override, then env vars
  const storedUrl = typeof window !== 'undefined' ? localStorage.getItem('oppsift_supabase_url') : '';
  const storedKey = typeof window !== 'undefined' ? localStorage.getItem('oppsift_supabase_key') : '';

  return {
    supabaseUrl: (storedUrl || import.meta.env.VITE_SUPABASE_URL || '').trim(),
    supabaseAnonKey: (storedKey || import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim(),
  };
}

export function saveSupabaseConfig(url: string, key: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('oppsift_supabase_url', url.trim());
    localStorage.setItem('oppsift_supabase_key', key.trim());
    // Clear cache to re-initialize
    cachedClient = null;
  }
}

export function clearSupabaseConfig() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('oppsift_supabase_url');
    localStorage.removeItem('oppsift_supabase_key');
    cachedClient = null;
  }
}

export function getMissingSupabaseEnvKeys(): string[] {
  const cfg = readSupabaseEnvConfig();
  const missing: string[] = [];
  if (!cfg.supabaseUrl) missing.push('VITE_SUPABASE_URL');
  if (!cfg.supabaseAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');
  return missing;
}

export function isSupabaseConfigured(): boolean {
  return getMissingSupabaseEnvKeys().length === 0;
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  if (!cachedClient) {
    const cfg = readSupabaseEnvConfig();
    try {
      cachedClient = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      });
    } catch (e) {
      console.error('Failed to initialize Supabase client:', e);
      return null;
    }
  }

  return cachedClient;
}
