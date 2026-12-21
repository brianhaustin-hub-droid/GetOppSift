import { IS_PROD } from '../env';

/**
 * Server-only email (Resend) configuration.
 *
 * Required server environment variables:
 * - RESEND_API_KEY (or EMAIL_PROVIDER_API_KEY as a legacy alias)
 * - EMAIL_FROM_ADDRESS
 *
 * Optional:
 * - EMAIL_REPLY_TO
 */
export interface EmailServerConfig {
  provider: 'resend';
  apiKey: string;
  fromAddress: string;
  replyTo: string;
}

export interface EmailConfigProblem {
  key: string;
  message: string;
}

export interface EmailConfigStatus {
  configured: boolean;
  source: 'environment';
  requiredKeys: string[];
  missingKeys: string[];
  invalidKeys: EmailConfigProblem[];
}

const PLACEHOLDER_PATTERN = /^(your_|<|replace|placeholder|example|change[_ -]?me)/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanEnvValue(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERN.test(value);
}

export function readEmailApiKey(): string {
  return cleanEnvValue(process.env.RESEND_API_KEY) || cleanEnvValue(process.env.EMAIL_PROVIDER_API_KEY);
}

export function readEmailEnvConfig(): EmailServerConfig {
  return {
    provider: 'resend',
    apiKey: readEmailApiKey(),
    fromAddress: cleanEnvValue(process.env.EMAIL_FROM_ADDRESS),
    replyTo: cleanEnvValue(process.env.EMAIL_REPLY_TO),
  };
}

export function getEmailConfigStatus(): EmailConfigStatus {
  const cfg = readEmailEnvConfig();
  const missingKeys: string[] = [];
  const invalidKeys: EmailConfigProblem[] = [];

  if (!cfg.apiKey) {
    missingKeys.push('RESEND_API_KEY');
    invalidKeys.push({ key: 'RESEND_API_KEY', message: 'RESEND_API_KEY (or EMAIL_PROVIDER_API_KEY) is missing.' });
  } else if (isPlaceholder(cfg.apiKey)) {
    invalidKeys.push({ key: 'RESEND_API_KEY', message: 'RESEND_API_KEY still holds a placeholder value.' });
  }

  if (!cfg.fromAddress) {
    missingKeys.push('EMAIL_FROM_ADDRESS');
    invalidKeys.push({ key: 'EMAIL_FROM_ADDRESS', message: 'EMAIL_FROM_ADDRESS is missing.' });
  } else if (isPlaceholder(cfg.fromAddress)) {
    invalidKeys.push({ key: 'EMAIL_FROM_ADDRESS', message: 'EMAIL_FROM_ADDRESS still holds a placeholder value.' });
  } else if (!EMAIL_PATTERN.test(cfg.fromAddress)) {
    invalidKeys.push({ key: 'EMAIL_FROM_ADDRESS', message: 'EMAIL_FROM_ADDRESS must be a valid email address.' });
  }

  if (cfg.replyTo && !EMAIL_PATTERN.test(cfg.replyTo)) {
    invalidKeys.push({ key: 'EMAIL_REPLY_TO', message: 'EMAIL_REPLY_TO must be a valid email address when set.' });
  }

  const dedupedInvalid = invalidKeys.filter((p) => !p.message.endsWith(' is missing.'));

  return {
    configured: missingKeys.length === 0 && dedupedInvalid.length === 0,
    source: 'environment',
    requiredKeys: ['RESEND_API_KEY', 'EMAIL_FROM_ADDRESS'],
    missingKeys,
    invalidKeys: dedupedInvalid,
  };
}

export function isEmailConfigured(): boolean {
  return getEmailConfigStatus().configured;
}

export function logEmailConfigurationStatus(): EmailConfigStatus {
  const status = getEmailConfigStatus();
  if (status.configured) {
    console.log('Resend email provider is configured (syntactically). Delivery is not tested by this check.');
    return status;
  }
  const problems = [
    ...status.missingKeys.map((key) => `${key} is missing`),
    ...status.invalidKeys.map((p) => `${p.key}: ${p.message}`),
  ];
  console.warn(`Resend email provider is not configured. ${problems.join('; ')}. Email delivery is disabled until configured.`);
  return status;
}
