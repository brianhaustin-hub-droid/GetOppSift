// Provider-neutral payment foundation. Real execution stays disabled until a
// provider is configured and verified. No API keys are invented here.

export interface PaymentProviderCharge {
  id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'succeeded' | 'failed' | 'refunded';
  metadata?: Record<string, string>;
}

export interface PaymentProviderPayout {
  id: string;
  amount: number;
  currency: string;
  destination: string;
  status: 'pending' | 'processing' | 'paid' | 'failed' | 'on_hold';
  providerReference?: string;
}

export interface PaymentProvider {
  readonly name: string;
  isConfigured(): boolean;
  // All methods below are intentionally not implemented for real providers yet.
  createCharge(input: { amount: number; currency: string; idempotencyKey: string }): Promise<PaymentProviderCharge>;
  createPayout(input: { amount: number; currency: string; destination: string; idempotencyKey: string }): Promise<PaymentProviderPayout>;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}

export class DisabledPaymentProvider implements PaymentProvider {
  readonly name = 'disabled';
  isConfigured(): boolean {
    return false;
  }
  async createCharge(): Promise<PaymentProviderCharge> {
    throw new Error('Payment provider is not configured; charge execution is disabled.');
  }
  async createPayout(): Promise<PaymentProviderPayout> {
    throw new Error('Payment provider is not configured; payout execution is disabled.');
  }
  verifyWebhookSignature(): boolean {
    return false;
  }
}

export function getPaymentProvider(): PaymentProvider {
  // Future: return a configured provider implementation when credentials exist.
  return new DisabledPaymentProvider();
}