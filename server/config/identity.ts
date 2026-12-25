// External identity provider foundation (disabled by default).
// OppSift uses first-party identity verification. External providers are not
// configured and must not be presented as operational.

export interface IdentityProviderConfig {
  provider: string;
  apiKey: string;
  templateId: string;
}

export function readIdentityProviderConfig(): IdentityProviderConfig {
  return {
    provider: (process.env.IDENTITY_VERIFICATION_PROVIDER || 'oppsift_first_party').trim(),
    apiKey: (process.env.IDENTITY_VERIFICATION_API_KEY || '').trim(),
    templateId: (process.env.IDENTITY_VERIFICATION_TEMPLATE_ID || '').trim(),
  };
}

export function isExternalIdentityProviderConfigured(): boolean {
  const cfg = readIdentityProviderConfig();
  return cfg.provider !== 'oppsift_first_party' && cfg.apiKey.length > 0;
}

export function isExternalIdentityEnabled(): boolean {
  // External identity verification is always disabled until a provider is
  // selected, configured, and verified. First-party verification remains active.
  return false;
}