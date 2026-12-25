// Cloudflare Worker entry for OppSift.
//
// One Worker serves everything:
// - /api/* and /sitemap.xml are handled by the existing Express app through
//   Cloudflare's official Node.js HTTP server adapter (cloudflare:node).
// - Frontend files are served by Cloudflare Workers Static Assets from ./dist.
//   Matching assets are answered by Cloudflare without running this script.
// - Unmatched paths reach this script. Existing files (for example robots.txt)
//   are served from the asset binding. Missing /assets/* files and non-HTML
//   requests get a real 404. Nested browser routes get index.html so the React
//   Router can handle them, including on refresh.
//
// Node.js compatibility (node:http, node:crypto, process.env) is enabled by
// default for compatibility dates on or after 2026-08-04 (see wrangler.jsonc).

import { httpServerHandler } from 'cloudflare:node';
import { createOppSiftApiApp } from './server/oppsiftApp';
import { runIdentityScheduler } from './server/services/identityVerificationService';

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS: AssetsBinding;
  [key: string]: unknown;
}

const EXPRESS_PORT = 3000;
const CANONICAL_HOST = 'getoppsift.com';
const CANONICAL_REDIRECT_HOSTS = new Set(['www.getoppsift.com']);

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https://*.supabase.co; media-src 'self' blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
};

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const expressApp = createOppSiftApiApp([]);
expressApp.listen(EXPRESS_PORT);
const expressHandler = httpServerHandler({ port: EXPRESS_PORT });

function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/');
}

function wantsHtml(request: Request): boolean {
  const accept = request.headers.get('accept') || '';
  return accept.includes('text/html') || accept.includes('*/*');
}

export default {
  // Cron trigger (see wrangler.jsonc): expired evidence cleanup and identity SLA checks.
  async scheduled(controller: { cron: string; scheduledTime: number }, _env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      runIdentityScheduler()
        .then((result) => {
          console.log(JSON.stringify({ level: 'info', job: 'identity_scheduler', cron: controller.cron, ...result }));
        })
        .catch((error) => {
          console.error('Identity scheduler failed:', error instanceof Error ? error.message : 'unknown error');
        }),
    );
  },

  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Canonical host: www.getoppsift.com permanently redirects to the root domain.
    if (CANONICAL_REDIRECT_HOSTS.has(url.hostname.toLowerCase())) {
      return Response.redirect(`https://${CANONICAL_HOST}${url.pathname}${url.search}`, 301);
    }

    if (isApiPath(url.pathname) || url.pathname === '/sitemap.xml' || (request.method !== 'GET' && request.method !== 'HEAD')) {
      try {
        return withSecurityHeaders(await expressHandler.fetch(request, env, ctx));
      } catch (error) {
        console.error('Worker Express handler failed:', error instanceof Error ? error.message : 'unknown error');
        if (isApiPath(url.pathname)) {
          return withSecurityHeaders(Response.json(
            { ok: false, error: { code: 'internal_error', message: 'An unexpected server error occurred.' } },
            { status: 500 },
          ));
        }
        return withSecurityHeaders(new Response('An unexpected server error occurred.', {
          status: 500,
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        }));
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) {
      return withSecurityHeaders(assetResponse);
    }

    // A missing bundle, image or other static file must be a real 404.
    // Never return index.html with HTTP 200 for these paths.
    const isAssetPath = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/src/');
    const hasFileExtension = /\.[a-zA-Z0-9]+$/.test(url.pathname);
    if (isAssetPath || hasFileExtension || !wantsHtml(request)) {
      return new Response('Not found.', {
        status: 404,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    // Nested SPA route (for example /opportunities/some-slug).
    const indexRequest = new Request(new URL('/', url).toString(), { method: 'GET' });
    const indexResponse = await env.ASSETS.fetch(indexRequest);
    if (indexResponse.status !== 200) {
      return new Response('Build output not found.', {
        status: 404,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }
    return withSecurityHeaders(new Response(indexResponse.body, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    }));
  },
};
