const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LINKEDIN_PROFILE_REGEX = /^https:\/\/(www\.)?linkedin\.com\/in\/[a-zA-Z0-9\-%_]{2,100}\/?$/;

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  if (password.length < 8) {
    issues.push('Use at least 8 characters.');
  }
  if (!/[A-Za-z]/.test(password)) {
    issues.push('Include at least one letter.');
  }
  if (!/[0-9]/.test(password)) {
    issues.push('Include at least one number.');
  }
  return {
    valid: issues.length === 0,
    issues,
  };
}

export function validateLinkedInProfileUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl: string | null;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: null, error: 'Please enter your LinkedIn public profile URL.' };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalizedUrl: null,
        error: 'LinkedIn profile URLs must begin with https://.',
      };
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname !== 'linkedin.com' && hostname !== 'www.linkedin.com') {
      return {
        valid: false,
        normalizedUrl: null,
        error: 'Please provide an official linkedin.com/in/ profile URL.',
      };
    }
    const normalized = `https://www.linkedin.com${parsed.pathname.replace(/\/+$/, '')}`;
    if (!LINKEDIN_PROFILE_REGEX.test(normalized)) {
      return {
        valid: false,
        normalizedUrl: null,
        error: 'Enter a valid personal profile URL (for example, https://www.linkedin.com/in/your-name).',
      };
    }
    return { valid: true, normalizedUrl: normalized };
  } catch {
    return {
      valid: false,
      normalizedUrl: null,
      error: 'Please enter a valid URL starting with https://www.linkedin.com/in/.',
    };
  }
}

export function isSafeSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 160;
}
