import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createOppSiftBaseApp } from '../server/createApp';
import { issueSessionToken } from '../server/middleware/auth';
import {
  getSupabaseConfigStatus,
  resetSupabaseClientCacheForTests,
} from '../server/config/supabase';

let server: http.Server;
let baseUrl = '';

async function jsonReq(
  urlPath: string,
  options: { method?: string; token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

function makeJwt(payload: Record<string, unknown>): string {
  const encode = (value: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.not-a-real-signature`;
}

const ROOT = process.cwd();
const SERVER_MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');

before(async () => {
  const { app, apiErrorHandler } = createOppSiftBaseApp([]);
  app.use('/api', apiErrorHandler);
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind test port');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('OppSift Part 6 — Supabase backend foundation', () => {
  it('Health endpoint reports Supabase configuration status without leaking secrets', async () => {
    const health = await jsonReq('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    assert.equal(typeof health.data.supabaseConfigured, 'boolean');
    assert.deepEqual(health.data.supabaseRequiredKeys, [
      'SUPABASE_URL',
      'SUPABASE_PUBLISHABLE_KEY',
      'SUPABASE_SECRET_KEY',
    ]);
    assert.ok(!JSON.stringify(health.data).includes('sb_secret_'));
  });

  it('Validates missing, placeholder and valid Supabase environment variables', () => {
    const saved = {
      url: process.env.SUPABASE_URL,
      publishable: process.env.SUPABASE_PUBLISHABLE_KEY,
      secret: process.env.SUPABASE_SECRET_KEY,
    };

    try {
      delete process.env.SUPABASE_URL;
      delete process.env.SUPABASE_PUBLISHABLE_KEY;
      delete process.env.SUPABASE_SECRET_KEY;
      resetSupabaseClientCacheForTests();

      const missing = getSupabaseConfigStatus();
      assert.equal(missing.configured, false);
      assert.deepEqual(missing.missingKeys, [
        'SUPABASE_URL',
        'SUPABASE_PUBLISHABLE_KEY',
        'SUPABASE_SECRET_KEY',
      ]);

      process.env.SUPABASE_URL = 'YOUR_SUPABASE_PROJECT_URL';
      process.env.SUPABASE_PUBLISHABLE_KEY = 'YOUR_SUPABASE_PUBLISHABLE_KEY';
      process.env.SUPABASE_SECRET_KEY = 'YOUR_SUPABASE_SECRET_KEY';
      const placeholders = getSupabaseConfigStatus();
      assert.equal(placeholders.configured, false);
      assert.equal(placeholders.invalidKeys.length, 3);

      process.env.SUPABASE_URL = 'not-a-url';
      process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_placeholder_value';
      process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_placeholder_value';
      const badUrl = getSupabaseConfigStatus();
      assert.equal(badUrl.configured, false);
      assert.ok(badUrl.invalidKeys.some((p) => p.key === 'SUPABASE_URL'));

      process.env.SUPABASE_URL = 'https://example-project.supabase.co';
      const valid = getSupabaseConfigStatus();
      assert.equal(valid.configured, true);
    } finally {
      if (saved.url === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = saved.url;
      if (saved.publishable === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
      else process.env.SUPABASE_PUBLISHABLE_KEY = saved.publishable;
      if (saved.secret === undefined) delete process.env.SUPABASE_SECRET_KEY;
      else process.env.SUPABASE_SECRET_KEY = saved.secret;
      resetSupabaseClientCacheForTests();
    }
  });

  it('Rejects missing, malformed, and expired authentication tokens with 401', async () => {
    const missing = await jsonReq('/api/v1/auth/me');
    assert.equal(missing.status, 401);
    assert.equal(missing.data.error.code, 'unauthorized');

    const malformedPreview = await jsonReq('/api/v1/auth/me', {
      token: makeJwt({ typ: 'OSPT', uid: 'x', exp: 1 }).replace('typ":"JWT', 'typ":"OSPT'),
    });
    assert.equal(malformedPreview.status, 401);

    const expiredPreview = issueSessionToken(
      {
        uid: 'dev-preview-contributor',
        email: 'contributor.preview@oppsift.local',
        displayName: 'Alex Morgan (Preview)',
        role: 'contributor',
        countryCode: 'GB',
        isPreviewAccount: true,
      },
      -60,
    );
    const expired = await jsonReq('/api/v1/auth/me', { token: expiredPreview });
    assert.equal(expired.status, 401);
    assert.equal(expired.data.error.code, 'invalid_token');

    const expiredSupabaseShaped = makeJwt({
      sub: '11111111-1111-4111-8111-111111111111',
      exp: Math.floor(Date.now() / 1000) - 120,
    });
    const expiredSupabase = await jsonReq('/api/v1/auth/me', { token: expiredSupabaseShaped });
    assert.equal(expiredSupabase.status, 401);
    assert.equal(expiredSupabase.data.error.code, 'expired_token');
  });

  it('Preserves development preview authentication as non-production only', async () => {
    const login = await jsonReq('/api/v1/auth/preview/login', {
      method: 'POST',
      body: { role: 'contributor' },
    });
    assert.equal(login.status, 200);
    const me = await jsonReq('/api/v1/auth/me', { token: login.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.account.isPreviewAccount, true);
    assert.equal(me.data.account.role, 'contributor');
  });

  it('Rejects invalid non-preview tokens when Supabase is not configured with a clear error', async () => {
    const savedUrl = process.env.SUPABASE_URL;
    const savedPub = process.env.SUPABASE_PUBLISHABLE_KEY;
    const savedSecret = process.env.SUPABASE_SECRET_KEY;
    try {
      delete process.env.SUPABASE_URL;
      delete process.env.SUPABASE_PUBLISHABLE_KEY;
      delete process.env.SUPABASE_SECRET_KEY;
      resetSupabaseClientCacheForTests();

      const res = await jsonReq('/api/v1/auth/me', {
        token: makeJwt({ sub: 'abc', exp: Math.floor(Date.now() / 1000) + 600 }),
      });
      assert.equal(res.status, 503);
      assert.equal(res.data.error.code, 'supabase_not_configured');
    } finally {
      if (savedUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = savedUrl;
      if (savedPub === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
      else process.env.SUPABASE_PUBLISHABLE_KEY = savedPub;
      if (savedSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
      else process.env.SUPABASE_SECRET_KEY = savedSecret;
      resetSupabaseClientCacheForTests();
    }
  });

  it('Backend server code contains no Firebase, Firestore, or Gemini initialization', () => {
    const files: string[] = ['server.ts'];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts')) files.push(path.relative(ROOT, full));
      }
    };
    walk(path.join(ROOT, 'server'));

    const forbidden = [
      /from\s+['"]firebase\//,
      /from\s+['"]firebase-admin/,
      /from\s+['"]@firebase\//,
      /from\s+['"]@google\/genai/,
      /from\s+['"]@google\/generative-ai/,
      /initializeApp\s*\(/,
      /getFirestore\s*\(/,
      /GoogleGenerativeAI/,
    ];

    for (const file of files) {
      const content = fs.readFileSync(path.join(ROOT, file), 'utf8');
      for (const pattern of forbidden) {
        assert.ok(
          !pattern.test(content),
          `${file} must not contain legacy backend integration matching ${pattern}`,
        );
      }
    }

    const metadata = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
    assert.deepEqual(metadata.majorCapabilities, []);
  });

  it('.env.example contains placeholders only and has no Gemini key', () => {
    const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
    assert.ok(envExample.includes('SUPABASE_URL='));
    assert.ok(envExample.includes('SUPABASE_PUBLISHABLE_KEY='));
    assert.ok(envExample.includes('SUPABASE_SECRET_KEY='));
    assert.ok(!/GEMINI_API_KEY\s*=/.test(envExample));
    assert.ok(!/sb_secret_[A-Za-z0-9_-]{20,}/.test(envExample));
    assert.ok(!/eyJ[A-Za-z0-9_-]{30,}/.test(envExample));
  });

  it('RLS coverage: every migration table enables RLS and has at least one policy', () => {
    const migrationFiles = fs
      .readdirSync(SERVER_MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    assert.ok(migrationFiles.length >= 2);

    const combined = migrationFiles
      .map((f) => fs.readFileSync(path.join(SERVER_MIGRATIONS_DIR, f), 'utf8'))
      .join('\n');

    const tables = Array.from(
      combined.matchAll(/create table if not exists public\.([a-z_]+)/g),
    ).map((m) => m[1]);
    assert.ok(tables.length >= 40, `expected foundational tables, found ${tables.length}`);

    // Some additive migrations enable RLS and create admin SELECT policies in a
    // DO block that loops over a table array. Recognise that form explicitly.
    const dynamicRlsTables = new Set<string>();
    const rlsLoopPattern = /foreach\s+t\s+in\s+array\s+array\[([^\]]+)\][\s\S]*?end loop;/g;
    for (const match of combined.matchAll(rlsLoopPattern)) {
      const block = match[0];
      const enables = block.includes("'alter table public.%I enable row level security', t");
      const policy = block.includes("'create policy %I on public.%I for select to authenticated using (public.is_admin())'");
      if (!enables || !policy) continue;
      for (const name of match[1].matchAll(/'([a-z_]+)'/g)) dynamicRlsTables.add(name[1]);
    }

    for (const table of tables) {
      const enablesRlsLiteral = new RegExp(
        `alter table public\\.${table} enable row level security;`,
      ).test(combined);
      assert.ok(
        enablesRlsLiteral || dynamicRlsTables.has(table),
        `${table} must enable row level security`,
      );

      const policyPattern = new RegExp(
        `create policy [a-z0-9_]+ on public\\.${table}\\b`,
        'g',
      );
      const policyCount = Array.from(combined.matchAll(policyPattern)).length;
      assert.ok(
        policyCount >= 1 || dynamicRlsTables.has(table),
        `${table} must have at least one RLS policy`,
      );
    }
  });

  it('RLS posture: no client write policies on privilege tables and no preview admin escalation', () => {
    const combined = fs
      .readdirSync(SERVER_MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => fs.readFileSync(path.join(SERVER_MIGRATIONS_DIR, f), 'utf8'))
      .join('\n');

    // user_roles has read-only policies (select). No insert/update/delete policy.
    assert.ok(!/create policy [a-z0-9_]+ on public\.user_roles\s+for (insert|update|delete)/i.test(combined));
    // organization_members has read-only policies.
    assert.ok(!/create policy [a-z0-9_]+ on public\.organization_members\s+for (insert|update|delete)/i.test(combined));
    // audit_logs has read-only policies.
    assert.ok(!/create policy [a-z0-9_]+ on public\.audit_logs\s+for (insert|update|delete)/i.test(combined));
    // Guard trigger blocks privileged profile column changes.
    assert.ok(combined.includes('guard_app_users_privileged_columns'));
    // Auth trigger never assigns admin role from metadata.
    const triggerFn = combined.match(
      /create or replace function public\.handle_new_auth_user\(\)[\s\S]*?\$\$;/,
    );
    assert.ok(triggerFn, 'handle_new_auth_user function must exist');
    assert.ok(!/user_roles/i.test(triggerFn[0]), 'auth trigger must not assign user_roles');
    assert.ok(
      !/raw_app_meta_data|raw_user_meta_data\s*->>\s*'role'/i.test(triggerFn[0].replace(/raw_user_meta_data\s*->>\s*'full_name'/i, '')),
      'auth trigger must not derive roles from metadata',
    );
  });
});
