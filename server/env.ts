import crypto from 'node:crypto';
import dotenv from 'dotenv';

// Cloudflare Workers provide configuration through Worker variables and secrets,
// which nodejs_compat exposes on process.env. There is no .env file on the
// Workers runtime, so only the Node.js entry points load dotenv.
const isCloudflareWorker =
  typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

// Load .env before any dependent module reads NODE_ENV or signing settings.
if (!isCloudflareWorker) {
  dotenv.config();
}

export const NODE_ENV = (process.env.NODE_ENV || '').trim().toLowerCase();
// Wrangler replaces process.env.NODE_ENV with its build mode at bundle time
// ("development" for `wrangler dev`), so Workers also set an explicit
// OPPSIFT_PLATFORM_ENV=production variable in wrangler.jsonc. Either signal
// enables production mode, which disables preview authentication.
export const IS_PROD =
  NODE_ENV === 'production' ||
  (process.env.OPPSIFT_PLATFORM_ENV || '').trim().toLowerCase() === 'production';

const PLACEHOLDER_SECRET_PATTERN =
  /^(your_|<|replace|placeholder|example|change[_ -]?me|dev[_ -]?secret|secret)/i;

function isWeakSigningSecret(value: string): boolean {
  if (value.length < 32) return true;
  if (PLACEHOLDER_SECRET_PATTERN.test(value)) return true;
  if (/^(.)\1+$/.test(value)) return true;
  if (new Set(value).size < 8) return true;
  return false;
}

// Preview authentication state is resolved lazily on first use. Cloudflare
// Workers forbid random value generation in global scope, and production never
// needs the preview signer.
let previewInitialized = false;
let previewAuthEnabled = false;
let previewSigningSecret = '';
let previewConfigWarning: string | null = null;

function initializePreviewAuth(): void {
  if (previewInitialized) return;
  previewInitialized = true;

  const explicitPreviewEnvironment =
    NODE_ENV === 'development' ||
    NODE_ENV === 'test' ||
    process.env.OPPSIFT_ENABLE_DEV_PREVIEW === 'true';
  const configuredSigningSecret = (process.env.SESSION_SIGNING_SECRET || '').trim();

  if (IS_PROD) {
    previewAuthEnabled = false;
    if (configuredSigningSecret) {
      previewConfigWarning =
        'SESSION_SIGNING_SECRET is ignored in production. Preview authentication is disabled.';
    }
  } else if (!explicitPreviewEnvironment) {
    previewAuthEnabled = false;
    previewConfigWarning =
      'Preview authentication is disabled. Set NODE_ENV=development (or explicitly set ' +
      'OPPSIFT_ENABLE_DEV_PREVIEW=true for a non-production environment) to enable it.';
  } else if (configuredSigningSecret) {
    if (isWeakSigningSecret(configuredSigningSecret)) {
      previewAuthEnabled = false;
      previewConfigWarning =
        'Preview authentication is disabled because SESSION_SIGNING_SECRET is a placeholder ' +
        'or too weak. Use at least 32 random characters, or leave it unset to generate an ' +
        'ephemeral per-boot key.';
    } else {
      previewAuthEnabled = true;
      previewSigningSecret = configuredSigningSecret;
    }
  } else {
    // No configured secret: use a random per-boot key. No known default exists.
    previewAuthEnabled = true;
    previewSigningSecret = crypto.randomBytes(32).toString('hex');
  }
}

export function isPreviewAuthEnabled(): boolean {
  initializePreviewAuth();
  return previewAuthEnabled && !IS_PROD;
}

export function getPreviewSigningSecret(): string | null {
  initializePreviewAuth();
  return isPreviewAuthEnabled() ? previewSigningSecret : null;
}

export function getPreviewConfigWarning(): string | null {
  initializePreviewAuth();
  return previewConfigWarning;
}

export function getTrustedPlatformOwners(): string[] {
  return (process.env.OPPSIFT_TRUSTED_PLATFORM_OWNERS || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

export function getPublicAppUrl(): string {
  // Cloudflare Workers set APP_URL in wrangler.jsonc vars (production) or in the
  // environment for staging. Requests from the same host are always allowed by
  // the CORS policy, so an unset APP_URL does not break the Worker's own origin.
  return (process.env.APP_URL || '').trim().replace(/\/$/, '');
}

export function logPreviewConfigurationStatus(): void {
  initializePreviewAuth();
  if (previewConfigWarning) {
    console.warn(previewConfigWarning);
  } else if (previewAuthEnabled) {
    console.log('Development preview authentication enabled (non-production only).');
  } else {
    console.log('Preview authentication disabled.');
  }
}
