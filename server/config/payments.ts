import { IS_PROD } from '../env';

export interface PaymentServerConfig {
  provider: 'none' | 'stripe';
  secretKey: string;
  webhookSecret: string;
  payoutWebhookSecret: string;
}

export interface PaymentConfigStatus {
  configured: boolean;
  provider: string;
  missingKeys: string[];
}

const PLACEHOLDER = /^(your_|<|replace|placeholder|example|change[_ -]?me)/i;

function clean(v: string | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

export function readPaymentConfig(): PaymentServerConfig {
  return {
    provider: clean(process.env.PAYMENT_PROVIDER) === 'stripe' ? 'stripe' : 'none',
    secretKey: clean(process.env.STRIPE_SECRET_KEY),
    webhookSecret: clean(process.env.STRIPE_WEBHOOK_SECRET) || clean(process.env.PAYOUT_WEBHOOK_SECRET),
    payoutWebhookSecret: clean(process.env.PAYOUT_WEBHOOK_SECRET),
  };
}

export function getPaymentConfigStatus(): PaymentConfigStatus {
  const cfg = readPaymentConfig();
  const missing: string[] = [];
  if (!cfg.secretKey) missing.push('STRIPE_SECRET_KEY');
  if (!cfg.webhookSecret) missing.push('STRIPE_WEBHOOK_SECRET (or PAYOUT_WEBHOOK_SECRET)');
  const configured = cfg.provider !== 'none' && cfg.secretKey.length > 0 && !PLACEHOLDER.test(cfg.secretKey);
  return { configured, provider: cfg.provider, missingKeys: configured ? [] : missing };
}

export function isPaymentConfigured(): boolean {
  return getPaymentConfigStatus().configured;
}

export function logPaymentConfigurationStatus(): PaymentConfigStatus {
  const status = getPaymentConfigStatus();
  if (status.configured) {
    console.log('Payment provider configured.');
  } else {
    console.log('Payment provider not configured; payout execution remains disabled.');
  }
  return status;
}