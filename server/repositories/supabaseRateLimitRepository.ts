import crypto from 'node:crypto';
import { adminClient } from './supabasePlatformRepository';

export const CONTACT_RATE_LIMIT = 10;
export const CONTACT_RATE_WINDOW_MS = 60 * 60 * 1000;

function rateLimitSecret(): string {
  const secret = process.env.CONTACT_RATE_LIMIT_HMAC_SECRET;
  if (secret && secret.trim().length > 0) return secret.trim();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('CONTACT_RATE_LIMIT_HMAC_SECRET is required in production.');
  }
  if (!rateLimitSecret.warned) {
    rateLimitSecret.warned = true;
    // eslint-disable-next-line no-console
    console.warn('CONTACT_RATE_LIMIT_HMAC_SECRET is not set; using an insecure development-only fallback.');
  }
  return 'dev-only-contact-rate-limit-secret-not-for-production';
}
rateLimitSecret.warned = false;

function hashIp(ip: string): string {
  return crypto.createHmac('sha256', rateLimitSecret()).update(ip).digest('hex');
}

/**
 * Atomically increments the counter for the given IP within the current hour
 * window and returns the new count. Returns whether the request is allowed.
 */
export async function consumeContactRateLimit(
  ip: string,
): Promise<{ allowed: boolean; count: number }> {
  const admin = adminClient();
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / CONTACT_RATE_WINDOW_MS) * CONTACT_RATE_WINDOW_MS);
  const expiresAt = new Date(windowStart.getTime() + CONTACT_RATE_WINDOW_MS * 2);

  // Best-effort cleanup of expired rows.
  try {
    await admin.from('contact_rate_limits').delete().lt('expires_at', new Date(now).toISOString());
  } catch {
    // Ignore cleanup failures.
  }

  const { data, error } = await admin.rpc('increment_contact_rate_limit', {
    p_ip_hash: hashIp(ip),
    p_window_start: windowStart.toISOString(),
    p_expires_at: expiresAt.toISOString(),
  });
  if (error) throw error;
  const count = typeof data === 'number' ? data : Number(data);
  return { allowed: count <= CONTACT_RATE_LIMIT, count };
}