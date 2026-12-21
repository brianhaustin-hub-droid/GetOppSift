import crypto from 'node:crypto';
import dotenv from 'dotenv';

// Load .env before any dependent module reads NODE_ENV or signing settings.
dotenv.config();

export const NODE_ENV = (process.env.NODE_ENV || '').trim().toLowerCase();
export const IS_PROD = NODE_ENV === 'production';

const explicitPreviewEnvironment =
  NODE_ENV === 'development' ||
  NODE_ENV === 'test' ||
  process.env.OPPSIFT_ENABLE_DEV_PREVIEW === 'true';

const PLACEHOLDER_SECRET_PATTERN =
  /^(your_|<|replace|placeholder|example|change[_ -]?me|dev[_ -]?secret|secret)/i;

function isWeakSigningSecret(value: string): boolean {
  if (value.length < 32) return true;
  if (PLACEHOLDER_SECRET_PATTERN.test(value)) return true;
  if (/^(.)\1+$/.test(value)) return true;
  if (new Set(value).size < 8) return true;
  return false;
}

let previewAuthEnabled = false;
let previewSigningSecret = '';
let previewConfigWarning: string | null = null;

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

export function isPreviewAuthEnabled(): boolean {
  return previewAuthEnabled && !IS_PROD;
}

export function getPreviewSigningSecret(): string | null {
  return isPreviewAuthEnabled() ? previewSigningSecret : null;
}

export function getPreviewConfigWarning(): string | null {
  return previewConfigWarning;
}

export function getTrustedPlatformOwners(): string[] {
  return (process.env.OPPSIFT_TRUSTED_PLATFORM_OWNERS || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

export function getPublicAppUrl(): string {
  return (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '')
    .trim()
    .replace(/\/$/, '');
}

export function logPreviewConfigurationStatus(): void {
  if (previewConfigWarning) {
    console.warn(previewConfigWarning);
  } else if (previewAuthEnabled) {
    console.log('Development preview authentication enabled (non-production only).');
  } else {
    console.log('Preview authentication disabled.');
  }
}

