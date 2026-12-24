import { z } from 'zod';
import type {
  BusinessDiscoveryItem,
  DiscoverySearchRequest,
  VerifyWebsiteResponse,
} from '@lead-finder/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { WebsiteVerificationService } from '../website-verification/websiteVerifier.service.js';
import { isDomainOnDenylist, normalizeWebsiteUrl } from '../website-verification/urlNormalizer.js';
import type {
  BusinessDiscoveryProvider,
  ExploreOutput,
  ProviderSearchOutput,
} from './businessProvider.interface.js';

/**
 * Free, keyless business discovery backed by OpenStreetMap's Nominatim search.
 *
 * Used automatically when no Google Places key is configured. Nominatim's usage
 * policy (https://operations.osmfoundation.org/policies/nominatim/) requires an
 * identifying User-Agent and at most one request per second, so calls are
 * serialised with a delay and each search is capped at a few requests.
 * Data is © OpenStreetMap contributors (ODbL) and must be attributed in the UI.
 */

const NOMINATIM_SEARCH_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const USER_AGENT = 'FreeFinder/0.1 (local business discovery)';
const NOMINATIM_PAGE_LIMIT = 40;
/** Extra requests a category may spend paging past its first page per phrase. */
const EXTRA_PAGE_BUDGET = 4;
/** Hard cap per search: at ~1 request/second this bounds a search to ~35 seconds. */
const MAX_REQUESTS_PER_SEARCH = 32;
/** Pages autopilot reads per phrase before moving on. */
const MAX_EXPLORE_PAGES = 3;
const REQUEST_INTERVAL_MS = 1100;
const RETRY_DELAY_MS = 2000;
const SOURCE_LABEL = 'OpenStreetMap';

/**
 * Search phrases per app category; Nominatim understands "<phrase> in <city>".
 * Phrases are OSM feature names (cafe, hairdresser) or words common in Indian
 * business names (coaching, dhaba, interiors), which Nominatim matches by name.
 */
const CATEGORY_PHRASES: Record<string, readonly string[]> = {
  Restaurants: ['restaurant', 'fast food', 'dhaba', 'food court'],
  Cafes: ['cafe', 'coffee', 'tea', 'ice cream'],
  Hotels: ['hotel', 'guest house', 'hostel', 'resort'],
  Gyms: ['gym', 'fitness centre', 'fitness', 'yoga'],
  'Salons and spas': ['hairdresser', 'beauty salon', 'salon', 'spa', 'parlour'],
  'Real estate agencies': ['estate agent', 'real estate', 'properties', 'builders'],
  'Coaching classes': ['coaching', 'classes', 'tuition', 'academy', 'institute'],
  'Retail shops': [
    'supermarket',
    'clothes shop',
    'electronics shop',
    'mobile phone shop',
    'jewellery',
    'shoe shop',
    'convenience store',
    'department store',
    'sweets',
    'bakery',
    'hardware store',
    'stationery',
  ],
  'Interior designers': ['interior design', 'interiors', 'interior decoration', 'furniture shop'],
  'Other local businesses': [
    'clinic',
    'dentist',
    'pharmacy',
    'optician',
    'car repair',
    'tailor',
    'photo studio',
    'travel agency',
    'laundry',
    'florist',
    'printing',
    'courier',
    'car showroom',
    'pet shop',
  ],
};

/**
 * "All" takes the first phrase of every category, then the second, and so on,
 * so the request cap still leaves every business type represented.
 */
function allCategoryPhrases(): string[] {
  const lists = Object.values(CATEGORY_PHRASES);
  const longest = Math.max(...lists.map((l) => l.length));
  const phrases: string[] = [];
  for (let i = 0; i < longest; i += 1) {
    for (const list of lists) {
      const phrase = list[i];
      if (phrase && !phrases.includes(phrase)) phrases.push(phrase);
    }
  }
  return phrases;
}

/** Nominatim classes that are places or roads, never businesses. */
const NON_BUSINESS_CLASSES = new Set([
  'highway',
  'place',
  'boundary',
  'landuse',
  'railway',
  'waterway',
  'natural',
  'route',
]);

const NominatimResultSchema = z.object({
  place_id: z.number(),
  osm_type: z.string().optional(),
  osm_id: z.number().optional(),
  category: z.string().optional(),
  type: z.string().optional(),
  name: z.string().optional(),
  display_name: z.string().optional(),
  address: z.record(z.string(), z.string()).optional(),
  extratags: z.record(z.string(), z.string()).nullable().optional(),
});
type NominatimResult = z.infer<typeof NominatimResultSchema>;

const NominatimResponseSchema = z.array(NominatimResultSchema);

export interface OpenStreetMapProviderOptions {
  fetchImpl?: typeof fetch;
  websiteVerifier?: WebsiteVerificationService;
  /** Delay between Nominatim requests; tests pass 0. */
  requestIntervalMs?: number;
  /** Delay before the single retry of a failed request; tests pass 0. */
  retryDelayMs?: number;
}

export function phrasesForCategory(category: string): readonly string[] {
  if (category === 'All') return allCategoryPhrases();
  const known = CATEGORY_PHRASES[category];
  if (known) return known;
  const trimmed = category.trim();
  return trimmed ? [trimmed] : allCategoryPhrases();
}

function requestBudget(phraseCount: number): number {
  return Math.min(MAX_REQUESTS_PER_SEARCH, phraseCount + EXTRA_PAGE_BUDGET);
}

function firstValue(tags: Record<string, string>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const raw = tags[key];
    if (!raw) continue;
    const first = raw.split(';')[0]?.trim();
    if (first) return first;
  }
  return null;
}

function humanize(value: string | undefined): string {
  if (!value) return 'Local business';
  const text = value.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function cityFromAddress(address: Record<string, string> | undefined, fallback: string): string {
  return (
    address?.city ??
    address?.town ??
    address?.village ??
    address?.municipality ??
    address?.county ??
    fallback
  );
}

function addressLine(result: NominatimResult, name: string, fallbackCity: string): string {
  const parts = (result.display_name ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts[0] === name) parts.shift();
  const withoutCountry = parts.filter((p) => p !== 'India');
  return withoutCountry.length > 0 ? withoutCountry.join(', ') : fallbackCity;
}

interface Candidate {
  key: string;
  result: NominatimResult;
  phone: string | null;
  website: string | null;
}

function toCandidate(key: string, result: NominatimResult): Candidate {
  const tags = result.extratags ?? {};
  return {
    key,
    result,
    phone: firstValue(tags, [
      'phone',
      'contact:phone',
      'contact:mobile',
      'mobile',
      'contact:whatsapp',
    ]),
    website: firstValue(tags, ['website', 'contact:website', 'url']),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class OpenStreetMapProvider implements BusinessDiscoveryProvider {
  public readonly providerName = 'openstreetmap';
  private readonly fetchImpl: typeof fetch;
  private readonly websiteVerifier: WebsiteVerificationService;
  private readonly requestIntervalMs: number;
  private readonly retryDelayMs: number;

  constructor(options: OpenStreetMapProviderOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.websiteVerifier = options.websiteVerifier ?? new WebsiteVerificationService();
    this.requestIntervalMs = options.requestIntervalMs ?? REQUEST_INTERVAL_MS;
    this.retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
  }

  /** Needs no key, so it is always usable. */
  public isConfigured(): boolean {
    return true;
  }

  public async searchBusinesses(request: DiscoverySearchRequest): Promise<ProviderSearchOutput> {
    const phrases = phrasesForCategory(request.category);
    const budget = requestBudget(phrases.length);
    const found = new Map<string, Candidate>();
    let withPhone = 0;
    let apiCallsMade = 0;
    // Only a phone makes a business reachable, so keep searching until enough
    // businesses with a phone are found, not merely enough businesses.
    const done = () => withPhone >= request.maxResults || apiCallsMade >= budget;

    for (const phrase of phrases) {
      if (done()) break;
      const excludeIds: number[] = [];
      // Page through one phrase until it runs dry, then move to the next phrase.
      while (!done()) {
        if (apiCallsMade > 0 && this.requestIntervalMs > 0) {
          await sleep(this.requestIntervalMs);
        }
        const page = await this.fetchPage(`${phrase} in ${request.city}`, excludeIds);
        apiCallsMade += 1;

        let added = 0;
        for (const result of page) {
          excludeIds.push(result.place_id);
          if (!this.isBusiness(result)) continue;
          const key = `${result.osm_type ?? 'node'}/${result.osm_id ?? result.place_id}`;
          if (found.has(key)) continue;
          const candidate = toCandidate(key, result);
          found.set(key, candidate);
          if (candidate.phone) withPhone += 1;
          added += 1;
        }
        if (page.length < NOMINATIM_PAGE_LIMIT || added === 0) break;
      }
    }

    // Reachable businesses first; within each group keep Nominatim's relevance order.
    const results = [...found.values()];
    results.sort((a, b) => Number(Boolean(b.phone)) - Number(Boolean(a.phone)));
    const selected = results.slice(0, request.maxResults);

    const verifications = await this.websiteVerifier.verifyMany(
      selected.map((r) => ({ url: r.website, sources: [SOURCE_LABEL] })),
      5,
    );

    const items = selected.map((entry, idx) =>
      this.toItem(entry, verifications[idx], request.city, request.category),
    );

    return { items, nextPageToken: null, apiCallsMade };
  }

  public explorePhrases(category: string): readonly string[] {
    return phrasesForCategory(category);
  }

  /** One phrase in one city. Businesses with their own website are only counted. */
  public async explorePhrase(
    phrase: string,
    city: string,
    category: string,
  ): Promise<ExploreOutput> {
    const found = new Map<string, Candidate>();
    const excludeIds: number[] = [];
    let apiCallsMade = 0;
    while (apiCallsMade < MAX_EXPLORE_PAGES) {
      // Also before the first page: autopilot calls this in a row.
      if (this.requestIntervalMs > 0) await sleep(this.requestIntervalMs);
      const page = await this.fetchPage(`${phrase} in ${city}`, excludeIds);
      apiCallsMade += 1;
      const before = found.size;
      for (const result of page) {
        excludeIds.push(result.place_id);
        if (!this.isBusiness(result)) continue;
        const key = `${result.osm_type ?? 'node'}/${result.osm_id ?? result.place_id}`;
        found.set(key, toCandidate(key, result));
      }
      if (page.length < NOMINATIM_PAGE_LIMIT || found.size === before) break;
    }

    const withoutSite = [...found.values()].filter(
      ({ website }) =>
        !website || isDomainOnDenylist(normalizeWebsiteUrl(website).normalizedDomain),
    );
    const verifications = await this.websiteVerifier.verifyMany(
      withoutSite.map((c) => ({ url: c.website, sources: [SOURCE_LABEL] })),
      5,
    );
    return {
      items: withoutSite.map((c, idx) => this.toItem(c, verifications[idx], city, category)),
      seen: found.size,
      apiCallsMade,
    };
  }

  private toItem(
    entry: Candidate,
    checked: VerifyWebsiteResponse | undefined,
    fallbackCity: string,
    category: string,
  ): BusinessDiscoveryItem {
    const name = (entry.result.name ?? '').trim();
    const city = cityFromAddress(entry.result.address, fallbackCity);
    const verification = checked ?? {
      websiteStatus: 'INCONCLUSIVE' as const,
      officialWebsite: null,
      evidence: {
        checkedUrl: entry.website,
        normalisedDomain: null,
        httpStatus: null,
        reason: 'Verification skipped.',
        denylistMatched: false,
        checkedAt: new Date().toISOString(),
        sourcesChecked: [SOURCE_LABEL],
      },
    };
    const placeId = `osm:${entry.key}`;

    return {
      id: placeId,
      placeId,
      name,
      category: category === 'All' ? humanize(entry.result.type) : category,
      address: addressLine(entry.result, name, city),
      city,
      phone: entry.phone,
      officialWebsite: verification.officialWebsite,
      mapLink: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${city}`)}`,
      rating: null,
      reviewCount: null,
      websiteStatus: verification.websiteStatus,
      evidence: verification.evidence,
      alreadyInLeads: false,
    };
  }

  private isBusiness(result: NominatimResult): boolean {
    if (!result.name?.trim()) return false;
    return !NON_BUSINESS_CLASSES.has(result.category ?? '');
  }

  private async fetchPage(
    query: string,
    excludeIds: readonly number[],
  ): Promise<NominatimResult[]> {
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      limit: String(NOMINATIM_PAGE_LIMIT),
      extratags: '1',
      addressdetails: '1',
    });
    if (excludeIds.length > 0) {
      params.set('exclude_place_ids', excludeIds.join(','));
    }
    const url = `${NOMINATIM_SEARCH_ENDPOINT}?${params.toString()}`;

    // One retry covers Nominatim's brief hiccups (network blips, 429, 5xx).
    let response: Response | null = null;
    let networkError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (attempt > 0) await sleep(this.retryDelayMs);
      try {
        response = await this.fetchImpl(url, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });
        networkError = null;
      } catch (err) {
        response = null;
        networkError = err;
        continue;
      }
      if (response.ok || (response.status !== 429 && response.status < 500)) break;
    }

    if (!response) {
      throw new AppError(
        502,
        'OSM_UPSTREAM_ERROR',
        'Could not reach OpenStreetMap search. Please try again in a moment.',
        networkError instanceof Error ? networkError.message : undefined,
      );
    }

    if (!response.ok) {
      const errorText = await response.text();
      if (response.status === 429) {
        throw new AppError(
          429,
          'OSM_RATE_LIMITED',
          'OpenStreetMap search is rate limiting requests. Wait a minute and try again.',
          errorText,
        );
      }
      throw new AppError(
        502,
        'OSM_UPSTREAM_ERROR',
        `OpenStreetMap search returned HTTP ${response.status}.`,
        errorText,
      );
    }

    const parsed = NominatimResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new AppError(
        502,
        'OSM_INVALID_RESPONSE',
        'OpenStreetMap search returned an unexpected payload format.',
        parsed.error.message,
      );
    }
    return parsed.data;
  }
}
