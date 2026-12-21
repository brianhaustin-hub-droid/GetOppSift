import { isEmailConfigured, readEmailEnvConfig } from '../../config/email';

export interface EmailAddress {
  email: string;
  name?: string;
}

interface EmailContent {
  subject: string;
  html?: string;
  text?: string;
}

export interface SendEmailInput extends EmailContent {
  to: string | string[];
  replyTo?: string;
  idempotencyKey?: string;
  tags?: Array<{ name: string; value: string }>;
}

export type EmailSendStatus =
  | 'accepted'
  | 'not_configured'
  | 'invalid_recipient'
  | 'invalid_message'
  | 'duplicate'
  | 'rate_limited'
  | 'provider_error';

export interface EmailSendResult {
  ok: boolean;
  provider: 'resend';
  status: EmailSendStatus;
  id?: string;
  retryable: boolean;
  message?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const DUPLICATE_TTL_MS = 10 * 60 * 1000;

// In-memory duplicate-event protection. This guards against repeated calls within
// a single server process; provider-side idempotency keys are also sent.
const recentKeys = new Map<string, number>();

function cleanupRecentKeys(now: number): void {
  for (const [key, expiresAt] of recentKeys) {
    if (expiresAt <= now) recentKeys.delete(key);
  }
}

function validateRecipients(to: string | string[]): string[] | null {
  const list = Array.isArray(to) ? to : [to];
  const normalized: string[] = [];
  for (const raw of list) {
    if (typeof raw !== 'string') return null;
    const value = raw.trim();
    if (!value || value.length > 254 || !EMAIL_PATTERN.test(value)) return null;
    normalized.push(value);
  }
  if (normalized.length === 0 || normalized.length > 50) return null;
  return normalized;
}

function logDiagnostic(message: string): void {
  // Intentionally contains no secrets, addresses, or message bodies.
  console.log(`[email] ${message}`);
}

export async function sendEmail(input: SendEmailInput): Promise<EmailSendResult> {
  const cfg = readEmailEnvConfig();

  if (!isEmailConfigured()) {
    logDiagnostic('provider not configured; email not sent');
    return {
      ok: false,
      provider: 'resend',
      status: 'not_configured',
      retryable: false,
      message: 'Email provider is not configured.',
    };
  }

  const recipients = validateRecipients(input.to);
  if (!recipients) {
    logDiagnostic('invalid recipient address');
    return {
      ok: false,
      provider: 'resend',
      status: 'invalid_recipient',
      retryable: false,
      message: 'One or more recipient addresses are invalid.',
    };
  }

  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  if (!subject || subject.length > 998) {
    logDiagnostic('invalid subject');
    return {
      ok: false,
      provider: 'resend',
      status: 'invalid_message',
      retryable: false,
      message: 'Email subject is required.',
    };
  }

  const html = typeof input.html === 'string' ? input.html : undefined;
  const text = typeof input.text === 'string' ? input.text : undefined;
  if (!html && !text) {
    logDiagnostic('missing body');
    return {
      ok: false,
      provider: 'resend',
      status: 'invalid_message',
      retryable: false,
      message: 'Email body (html or text) is required.',
    };
  }

  const now = Date.now();
  cleanupRecentKeys(now);
  const idempotencyKey = typeof input.idempotencyKey === 'string' && input.idempotencyKey.trim()
    ? input.idempotencyKey.trim()
    : undefined;
  if (idempotencyKey) {
    const expiresAt = recentKeys.get(idempotencyKey);
    if (expiresAt && expiresAt > now) {
      logDiagnostic('duplicate event suppressed');
      return {
        ok: false,
        provider: 'resend',
        status: 'duplicate',
        retryable: false,
        message: 'Duplicate email event suppressed.',
      };
    }
  }

  const replyTo = input.replyTo ? input.replyTo.trim() : cfg.replyTo;
  if (replyTo && !EMAIL_PATTERN.test(replyTo)) {
    logDiagnostic('invalid reply-to address');
    return {
      ok: false,
      provider: 'resend',
      status: 'invalid_message',
      retryable: false,
      message: 'Reply-to address is invalid.',
    };
  }

  const payload: Record<string, unknown> = {
    from: cfg.fromAddress,
    to: recipients,
    subject,
  };
  if (html) payload.html = html;
  if (text) payload.text = text;
  if (replyTo) payload.reply_to = replyTo;
  if (input.tags && Array.isArray(input.tags)) payload.tags = input.tags;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${cfg.apiKey}`,
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  let response: Response;
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch (error) {
    logDiagnostic('network error contacting provider');
    return {
      ok: false,
      provider: 'resend',
      status: 'provider_error',
      retryable: true,
      message: error instanceof Error ? error.message : 'Network error contacting email provider.',
    };
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (response.status === 429) {
    logDiagnostic('provider rate limited');
    return {
      ok: false,
      provider: 'resend',
      status: 'rate_limited',
      retryable: true,
      message: 'Email provider rate limit exceeded.',
    };
  }

  if (!response.ok) {
    const message = extractProviderMessage(body) || `Provider returned ${response.status}.`;
    logDiagnostic(`provider rejected request (${response.status})`);
    return {
      ok: false,
      provider: 'resend',
      status: 'provider_error',
      retryable: response.status >= 500,
      message,
    };
  }

  const id = extractProviderId(body);
  if (!id) {
    logDiagnostic('provider response missing id');
    return {
      ok: false,
      provider: 'resend',
      status: 'provider_error',
      retryable: true,
      message: 'Email provider did not return a message id.',
    };
  }

  if (idempotencyKey) {
    recentKeys.set(idempotencyKey, now + DUPLICATE_TTL_MS);
  }

  logDiagnostic(`provider accepted message (id=${id})`);
  // Provider acceptance is not proof of delivery.
  return {
    ok: true,
    provider: 'resend',
    status: 'accepted',
    id,
    retryable: false,
  };
}

function extractProviderId(body: unknown): string | undefined {
  if (typeof body === 'object' && body !== null) {
    const record = body as Record<string, unknown>;
    if (typeof record.id === 'string') return record.id;
    if (typeof record.data === 'object' && record.data !== null) {
      const data = record.data as Record<string, unknown>;
      if (typeof data.id === 'string') return data.id;
    }
  }
  return undefined;
}

function extractProviderMessage(body: unknown): string | undefined {
  if (typeof body === 'object' && body !== null) {
    const record = body as Record<string, unknown>;
    if (typeof record.message === 'string') return record.message;
    if (typeof record.error === 'string') return record.error;
    if (typeof record.error === 'object' && record.error !== null) {
      const err = record.error as Record<string, unknown>;
      if (typeof err.message === 'string') return err.message;
    }
  }
  return undefined;
}

export function resetEmailDedupForTests(): void {
  recentKeys.clear();
}
