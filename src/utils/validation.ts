export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
}

export function validateLinkedInProfileUrl(rawInput: string): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Enter your public LinkedIn profile URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Enter a valid URL starting with https://www.linkedin.com/in/.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'LinkedIn profile URLs must use https://.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'linkedin.com' && host !== 'www.linkedin.com') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Hostname must be linkedin.com or www.linkedin.com.',
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!/^\/in\/[a-zA-Z0-9\-%_]{2,100}$/.test(cleanPath)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Provide a valid public LinkedIn /in/ profile URL such as https://www.linkedin.com/in/your-handle.',
    };
  }

  return {
    valid: true,
    normalizedUrl: `https://www.linkedin.com${cleanPath}`,
  };
}
