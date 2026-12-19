import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  getSupabaseAdminClient,
  getSupabasePublishableServerClient,
  logSupabaseConfigurationStatus,
  resetSupabaseClientCacheForTests,
} from '../server/config/supabase';
import {
  checkSupabaseConnectivity,
  REQUIRED_SCHEMA_TABLES,
  type ConnectivityAdminClient,
  type ConnectivityAdminError,
} from '../server/services/supabase/connectivityDiagnostics';

const ROOT = process.cwd();

const SYNTHETIC_URL = 'https://staging-test.supabase.co';
const SYNTHETIC_PUBLISHABLE = 'sb_publishable_local_test_1234567890';
const SYNTHETIC_SECRET = 'sb_secret_local_test_1234567890';

const ENV_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SECRET_KEY',
] as const;

function saveEnv(): Record<string, string | undefined> {
  return Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
}

function restoreEnv(saved: Record<string, string | undefined>): void {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  resetSupabaseClientCacheForTests();
}

function setConfiguredEnv(): void {
  process.env.SUPABASE_URL = SYNTHETIC_URL;
  process.env.SUPABASE_PUBLISHABLE_KEY = SYNTHETIC_PUBLISHABLE;
  process.env.SUPABASE_SECRET_KEY = SYNTHETIC_SECRET;
  resetSupabaseClientCacheForTests();
}

function clearEnv(): void {
  for (const key of ENV_KEYS) delete process.env[key];
  resetSupabaseClientCacheForTests();
}

function fakeAdmin(
  errorsByTable: Record<string, ConnectivityAdminError> = {},
): ConnectivityAdminClient {
  return {
    from(table: string) {
      return {
        select() {
          return {
            limit: async () => ({ error: errorsByTable[table] ?? null }),
          };
        },
      };
    },
  };
}

function healthyFetch(
  onCall?: (url: string, init?: RequestInit) => void,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (onCall) onCall(String(input), init);
    return new Response(
      JSON.stringify({ name: 'GoTrue', version: 'test', description: 'Auth' }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }) as typeof fetch;
}

describe('OppSift Part 7 — Supabase staging connection diagnostics', () => {
  it('reports missing credentials by name and makes no network request', async () => {
    const saved = saveEnv();
    try {
      clearEnv();
      let fetchCalled = false;
      const report = await checkSupabaseConnectivity({
        fetchImpl: (async () => {
          fetchCalled = true;
          throw new Error('network must not be called');
        }) as typeof fetch,
        adminClient: null,
      });

      assert.equal(report.status, 'credentials_missing');
      assert.equal(report.credentials.configured, false);
      assert.deepEqual(report.credentials.missingKeys, [...ENV_KEYS]);
      assert.deepEqual(report.credentials.invalidKeys, []);
      assert.equal(report.endpointReachable, false);
      assert.equal(report.endpointHttpStatus, null);
      assert.equal(report.authenticationServiceReachable, false);
      assert.equal(report.databaseSchemaInstalled, null);
      assert.equal(report.databaseAccessVerified, null);
      assert.equal(report.readOnly, true);
      assert.equal(report.liveUserAuthenticationTested, false);
      assert.equal(fetchCalled, false);
    } finally {
      restoreEnv(saved);
    }
  });

  it('stops on invalid or placeholder credentials without network or database access', async () => {
    const saved = saveEnv();
    try {
      setConfiguredEnv();
      process.env.SUPABASE_URL = 'YOUR_SUPABASE_PROJECT_URL';
      process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_secret_wrong_prefix_1234567890';
      resetSupabaseClientCacheForTests();

      let fetchCalled = false;
      const report = await checkSupabaseConnectivity({
        fetchImpl: (async () => {
          fetchCalled = true;
          throw new Error('network must not be called');
        }) as typeof fetch,
        adminClient: null,
      });

      assert.equal(report.status, 'credentials_invalid');
      assert.equal(report.credentials.missingKeys.length, 0);
      assert.ok(report.credentials.invalidKeys.some((p) => p.key === 'SUPABASE_URL'));
      assert.ok(
        report.credentials.invalidKeys.some((p) => p.key === 'SUPABASE_PUBLISHABLE_KEY'),
      );
      assert.equal(fetchCalled, false);
      assert.ok(!JSON.stringify(report).includes(SYNTHETIC_SECRET));
    } finally {
      restoreEnv(saved);
    }
  });

  it('reports an unreachable endpoint without leaking keys', async () => {
    const saved = saveEnv();
    try {
      setConfiguredEnv();
      const report = await checkSupabaseConnectivity({
        fetchImpl: (async () => {
          throw new Error('network down');
        }) as typeof fetch,
        adminClient: null,
      });

      assert.equal(report.status, 'endpoint_unreachable');
      assert.equal(report.endpointReachable, false);
      assert.equal(report.endpointHttpStatus, null);
      assert.equal(report.authenticationServiceReachable, false);
      assert.equal(report.databaseSchemaInstalled, null);
      assert.equal(report.databaseAccessVerified, null);
      const serialized = JSON.stringify(report);
      assert.ok(!serialized.includes(SYNTHETIC_SECRET));
      assert.ok(!serialized.includes(SYNTHETIC_PUBLISHABLE));
    } finally {
      restoreEnv(saved);
    }
  });

  it('separates endpoint reachability from authentication service reachability', async () => {
    const saved = saveEnv();
    try {
      setConfiguredEnv();
      const report = await checkSupabaseConnectivity({
        fetchImpl: (async () =>
          new Response('service unavailable', { status: 503 })) as typeof fetch,
        adminClient: null,
      });

      assert.equal(report.status, 'authentication_unreachable');
      assert.equal(report.endpointReachable, true);
      assert.equal(report.endpointHttpStatus, 503);
      assert.equal(report.authenticationServiceReachable, false);
      assert.equal(report.databaseSchemaInstalled, null);
      assert.equal(report.databaseAccessVerified, null);
    } finally {
      restoreEnv(saved);
    }
  });

  it('uses the existing publishable-key health request and reports schema not installed', async () => {
    const saved = saveEnv();
    try {
      setConfiguredEnv();
      let calledUrl = '';
      let apikeyHeader = '';
      const report = await checkSupabaseConnectivity({
        fetchImpl: healthyFetch((url, init) => {
          calledUrl = url;
          apikeyHeader = String(
            (init?.headers as Record<string, string> | undefined)?.apikey ?? '',
          );
        }),
        adminClient: fakeAdmin({ company_projects: { code: 'PGRST205', status: 404 } }),
      });

      assert.equal(calledUrl, `${SYNTHETIC_URL}/auth/v1/health`);
      assert.equal(apikeyHeader, SYNTHETIC_PUBLISHABLE);
      assert.equal(report.status, 'database_schema_not_installed');
      assert.equal(report.endpointReachable, true);
      assert.equal(report.authenticationServiceReachable, true);
      assert.equal(report.databaseSchemaInstalled, false);
      assert.equal(report.databaseAccessVerified, false);
      assert.deepEqual(report.checkedTables, [...REQUIRED_SCHEMA_TABLES]);
      assert.ok(!JSON.stringify(report).includes(SYNTHETIC_SECRET));
    } finally {
      restoreEnv(saved);
    }
  });

  it('reports database access unverified on permission or auth errors', async () => {
    const saved = saveEnv();
    try {
      setConfiguredEnv();
      const report = await checkSupabaseConnectivity({
        fetchImpl: healthyFetch(),
        adminClient: fakeAdmin({ app_users: { status: 401 } }),
      });

      assert.equal(report.status, 'database_access_unverified');
      assert.equal(report.endpointReachable, true);
      assert.equal(report.authenticationServiceReachable, true);
      assert.equal(report.databaseSchemaInstalled, null);
      assert.equal(report.databaseAccessVerified, false);
    } finally {
      restoreEnv(saved);
    }
  });

  it('reports connected only when endpoint, auth, schema and database access are verified', async () => {
    const saved = saveEnv();
    try {
      setConfiguredEnv();
      const report = await checkSupabaseConnectivity({
        fetchImpl: healthyFetch(),
        adminClient: fakeAdmin(),
      });

      assert.equal(report.status, 'connected');
      assert.equal(report.credentials.configured, true);
      assert.equal(report.endpointReachable, true);
      assert.equal(report.endpointHttpStatus, 200);
      assert.equal(report.authenticationServiceReachable, true);
      assert.equal(report.databaseSchemaInstalled, true);
      assert.equal(report.databaseAccessVerified, true);
      assert.equal(report.liveUserAuthenticationTested, false);
      assert.equal(report.readOnly, true);
      const serialized = JSON.stringify(report);
      assert.ok(!serialized.includes(SYNTHETIC_SECRET));
      assert.ok(!serialized.includes(SYNTHETIC_PUBLISHABLE));
    } finally {
      restoreEnv(saved);
    }
  });

  it('existing Express backend clients initialize lazily and fail closed when configuration is missing', () => {
    const saved = saveEnv();
    const logs: string[] = [];
    const warnings: string[] = [];
    const originalLog = console.log;
    const originalWarn = console.warn;

    try {
      setConfiguredEnv();
      const admin = getSupabaseAdminClient();
      const publishable = getSupabasePublishableServerClient();
      assert.ok(admin, 'secret-key admin client should initialize with valid config');
      assert.ok(
        publishable,
        'publishable server client should initialize with valid config',
      );
      assert.notEqual(admin, publishable);
      assert.equal(getSupabaseAdminClient(), admin, 'admin client should be cached');

      console.log = (...args: unknown[]) => {
        logs.push(args.map(String).join(' '));
      };
      console.warn = (...args: unknown[]) => {
        warnings.push(args.map(String).join(' '));
      };

      const configuredStatus = logSupabaseConfigurationStatus();
      assert.equal(configuredStatus.configured, true);

      clearEnv();
      const missingStatus = logSupabaseConfigurationStatus();
      assert.equal(missingStatus.configured, false);
      assert.deepEqual(missingStatus.missingKeys, [...ENV_KEYS]);
      assert.equal(getSupabaseAdminClient(), null);
      assert.equal(getSupabasePublishableServerClient(), null);

      const allLogs = [...logs, ...warnings].join('\n');
      assert.ok(!allLogs.includes(SYNTHETIC_SECRET));
      assert.ok(!allLogs.includes(SYNTHETIC_PUBLISHABLE));
      assert.ok(allLogs.includes('SUPABASE_URL is missing'));
    } finally {
      console.log = originalLog;
      console.warn = originalWarn;
      restoreEnv(saved);
    }
  });

  it('frontend source uses only browser-safe variables and never references server secrets', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) files.push(full);
      }
    };
    walk(path.join(ROOT, 'src'));

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      assert.ok(
        !content.includes('SUPABASE_SECRET_KEY'),
        `${path.relative(ROOT, file)} must not reference SUPABASE_SECRET_KEY`,
      );
      assert.ok(
        !content.includes('VITE_SUPABASE_SECRET_KEY'),
        `${path.relative(ROOT, file)} must not reference VITE_SUPABASE_SECRET_KEY`,
      );
      assert.ok(
        !/import\.meta\.env\.SUPABASE_[A-Z_]+/.test(content),
        `${path.relative(ROOT, file)} must only read VITE_ frontend variables`,
      );
    }

    const frontendClient = fs.readFileSync(
      path.join(ROOT, 'src', 'lib', 'supabaseClient.ts'),
      'utf8',
    );
    assert.ok(frontendClient.includes('VITE_SUPABASE_URL'));
    assert.ok(frontendClient.includes('VITE_SUPABASE_PUBLISHABLE_KEY'));
    assert.ok(!frontendClient.includes('VITE_SUPABASE_ANON_KEY'));
    assert.ok(!frontendClient.includes('SUPABASE_SECRET_KEY'));
    assert.ok(
      !/localStorage\.getItem\(\s*['"]oppsift_supabase_(url|key)['"]\s*\)/.test(frontendClient),
      'Frontend must not read pasted Supabase credentials from localStorage',
    );

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      assert.ok(
        !/from\s+['"]firebase(\/|['"])|from\s+['"]@firebase\//.test(content),
        `${path.relative(ROOT, file)} must not import Firebase`,
      );
      assert.ok(
        !/VITE_FIREBASE_/.test(content),
        `${path.relative(ROOT, file)} must not reference removed VITE_FIREBASE_ variables`,
      );
    }

    const viteConfig = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
    assert.ok(
      !/envPrefix\s*:/.test(viteConfig) ||
        /envPrefix\s*:\s*['"]VITE_['"]/.test(viteConfig),
      'Vite must keep the VITE_ environment prefix boundary',
    );
  });

  it('.env.example documents staging variable names with placeholders only', () => {
    const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
    assert.ok(envExample.includes('SUPABASE_URL="YOUR_SUPABASE_PROJECT_URL"'));
    assert.ok(envExample.includes('SUPABASE_PUBLISHABLE_KEY="YOUR_SUPABASE_PUBLISHABLE_KEY"'));
    assert.ok(envExample.includes('SUPABASE_SECRET_KEY="YOUR_SUPABASE_SECRET_KEY"'));
    assert.ok(envExample.includes('VITE_SUPABASE_URL=""'));
    assert.ok(envExample.includes('VITE_SUPABASE_PUBLISHABLE_KEY=""'));
    assert.ok(!envExample.includes('VITE_SUPABASE_ANON_KEY='));
    assert.ok(!envExample.includes('VITE_FIREBASE_'));
    assert.ok(!/sb_secret_[A-Za-z0-9_-]{20,}/.test(envExample));
    assert.ok(!/sb_publishable_[A-Za-z0-9_-]{20,}/.test(envExample));
    assert.ok(!/eyJ[A-Za-z0-9_-]{30,}/.test(envExample));
    assert.ok(!/\bNEXT_PUBLIC_SUPABASE_/.test(envExample));
  });
});
