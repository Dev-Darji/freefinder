import { SOCIAL_DIRECTORY_DENYLIST } from '../../config/constants.js';

export interface NormalizedUrlResult {
  valid: boolean;
  normalizedUrl: string | null;
  normalizedDomain: string | null;
  reason?: string;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'igshid',
]);

export function isDomainOnDenylist(domain: string | null): boolean {
  if (!domain) return false;
  const clean = domain.replace(/^www\./i, '').toLowerCase();
  return SOCIAL_DIRECTORY_DENYLIST.some(
    (blocked) => clean === blocked || clean.endsWith(`.${blocked}`),
  );
}

export function normalizeWebsiteUrl(rawUrl: string | null | undefined): NormalizedUrlResult {
  if (!rawUrl || rawUrl.trim().length === 0) {
    return {
      valid: false,
      normalizedUrl: null,
      normalizedDomain: null,
      reason: 'No website URL provided.',
    };
  }

  const trimmed = rawUrl.trim();
  if (/^(mailto|tel|javascript|data):/i.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: null,
      normalizedDomain: null,
      reason: 'Non-HTTP contact URI is not a website.',
    };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalizedUrl: null,
        normalizedDomain: null,
        reason: `Unsupported URL protocol "${parsed.protocol}".`,
      };
    }

    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return {
        valid: false,
        normalizedUrl: null,
        normalizedDomain: null,
        reason: 'URL hostname is missing a valid public domain.',
      };
    }

    parsed.hash = '';
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }

    const normalizedDomain = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      normalizedDomain,
    };
  } catch {
    return {
      valid: false,
      normalizedUrl: null,
      normalizedDomain: null,
      reason: 'Website URL could not be parsed.',
    };
  }
}
