import { describe, expect, it, vi } from 'vitest';
import type { DiscoverySearchRequest } from '@lead-finder/shared';
import { AppError } from '../src/middleware/errorHandler.js';
import {
  OpenStreetMapProvider,
  phrasesForCategory,
} from '../src/services/business/openStreetMapProvider.js';
import { createDiscoveryProvider } from '../src/services/business/discovery.service.js';
import { WebsiteVerificationService } from '../src/services/website-verification/websiteVerifier.service.js';

type FetchMock = ReturnType<typeof vi.fn<typeof fetch>>;

const baseRequest: DiscoverySearchRequest = {
  city: 'Surat',
  category: 'Cafes',
  radiusKm: 10,
  websiteStatus: 'ALL',
  maxResults: 25,
  page: 1,
  pageSize: 12,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** A fetch mock that answers an empty result list unless a call is queued with Once. */
function nominatimMock(): FetchMock {
  return vi.fn<typeof fetch>().mockImplementation(() => Promise.resolve(jsonResponse([])));
}

function requestUrl(fetchMock: FetchMock, callIdx: number): URL {
  const input = fetchMock.mock.calls[callIdx]?.[0];
  if (typeof input === 'string' || input instanceof URL) return new URL(input);
  throw new Error(`fetch call ${callIdx} had no string URL`);
}

function makeVerifier(): WebsiteVerificationService {
  const probe = vi.fn<typeof fetch>().mockResolvedValue(new Response('ok', { status: 200 }));
  return new WebsiteVerificationService({ fetchImpl: probe, backoffBaseMs: 1 });
}

function makeProvider(fetchMock: FetchMock): OpenStreetMapProvider {
  return new OpenStreetMapProvider({
    fetchImpl: fetchMock,
    websiteVerifier: makeVerifier(),
    requestIntervalMs: 0,
    retryDelayMs: 0,
  });
}

function business(id: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    place_id: id,
    osm_type: 'node',
    osm_id: 10_000 + id,
    category: 'amenity',
    type: 'restaurant',
    name: `Business ${id}`,
    display_name: `Business ${id}, Surat, India`,
    ...extra,
  };
}

describe('OpenStreetMapProvider', () => {
  it('is always configured because it needs no key', () => {
    expect(makeProvider(nominatimMock()).isConfigured()).toBe(true);
  });

  it('maps Nominatim results, skips non-businesses and lists phone holders first', async () => {
    const fetchMock = nominatimMock().mockResolvedValueOnce(
      jsonResponse([
        {
          place_id: 1,
          osm_type: 'node',
          osm_id: 101,
          category: 'amenity',
          type: 'cafe',
          name: 'Quiet Cafe',
          display_name: 'Quiet Cafe, Vesu, Surat, Gujarat, 395007, India',
          address: { city: 'Surat' },
          extratags: {},
        },
        {
          place_id: 2,
          osm_type: 'way',
          osm_id: 202,
          category: 'amenity',
          type: 'cafe',
          name: 'Aroma Cafe',
          display_name: 'Aroma Cafe, Dumas Road, Surat, Gujarat, India',
          address: { city: 'Surat' },
          extratags: {
            'contact:phone': '+91 98765 43210;+91 90000 00000',
            website: 'https://aromacafe.in',
          },
        },
        {
          place_id: 3,
          osm_type: 'way',
          osm_id: 303,
          category: 'highway',
          type: 'residential',
          name: 'Cafe Street',
          display_name: 'Cafe Street, Surat, India',
        },
      ]),
    );

    const output = await makeProvider(fetchMock).searchBusinesses(baseRequest);

    // One request per Cafes phrase: cafe, coffee, tea, ice cream.
    expect(output.apiCallsMade).toBe(4);
    expect(output.nextPageToken).toBeNull();
    expect(output.items.map((i) => i.name)).toEqual(['Aroma Cafe', 'Quiet Cafe']);

    const [aroma, quiet] = output.items;
    expect(aroma?.placeId).toBe('osm:way/202');
    expect(aroma?.phone).toBe('+91 98765 43210');
    expect(aroma?.address).toBe('Dumas Road, Surat, Gujarat');
    expect(aroma?.category).toBe('Cafes');
    expect(aroma?.mapLink).toContain('google.com/maps/search');
    expect(quiet?.phone).toBeNull();

    const url = requestUrl(fetchMock, 0);
    expect(url.searchParams.get('q')).toBe('cafe in Surat');
    expect(url.searchParams.get('extratags')).toBe('1');
    expect(requestUrl(fetchMock, 3).searchParams.get('q')).toBe('ice cream in Surat');
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['User-Agent']).toMatch(/FreeFinder/);
  });

  it('pages a phrase with exclude_place_ids, then moves on to the next phrase', async () => {
    const fullPage = Array.from({ length: 40 }, (_, i) => business(i + 1));
    const fetchMock = nominatimMock()
      .mockResolvedValueOnce(jsonResponse(fullPage))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([business(500, { name: 'Quick Bites' })]));

    const output = await makeProvider(fetchMock).searchBusinesses({
      ...baseRequest,
      category: 'Restaurants',
      maxResults: 50,
    });

    // restaurant (2 pages) + fast food + dhaba + food court.
    expect(output.apiCallsMade).toBe(5);
    expect(output.items).toHaveLength(41);
    expect(requestUrl(fetchMock, 1).searchParams.get('exclude_place_ids')?.split(',')).toHaveLength(
      40,
    );
    expect(requestUrl(fetchMock, 2).searchParams.get('q')).toBe('fast food in Surat');
  });

  it('stops searching once enough businesses with a phone are found', async () => {
    const withPhones = Array.from({ length: 12 }, (_, i) =>
      business(i + 1, { extratags: { phone: `98250${String(10000 + i)}` } }),
    );
    const fetchMock = nominatimMock().mockResolvedValueOnce(jsonResponse(withPhones));

    const output = await makeProvider(fetchMock).searchBusinesses({
      ...baseRequest,
      maxResults: 10,
    });

    expect(output.apiCallsMade).toBe(1);
    expect(output.items).toHaveLength(10);
    expect(output.items.every((i) => i.phone)).toBe(true);
  });

  it('retries a failed request once before giving up', async () => {
    const fetchMock = nominatimMock()
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(jsonResponse([business(1, { type: 'cafe', name: 'Retry Cafe' })]));

    const output = await makeProvider(fetchMock).searchBusinesses(baseRequest);

    expect(output.items.map((i) => i.name)).toEqual(['Retry Cafe']);
    expect(output.apiCallsMade).toBe(4);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('turns a repeated HTTP 429 into OSM_RATE_LIMITED', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(new Response('slow down', { status: 429 })));

    const error = await makeProvider(fetchMock)
      .searchBusinesses(baseRequest)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('OSM_RATE_LIMITED');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('OpenStreetMapProvider.explorePhrase', () => {
  it('searches one phrase in one city and leaves out businesses with their own website', async () => {
    const fetchMock = nominatimMock().mockResolvedValueOnce(
      jsonResponse([
        business(1, { extratags: { phone: '98250 11111' } }),
        business(2, { extratags: { website: 'https://own-site.in' } }),
        business(3, { extratags: { website: 'https://www.facebook.com/shop' } }),
      ]),
    );
    const output = await makeProvider(fetchMock).explorePhrase('dhaba', 'Pune', 'Restaurants');
    expect(output).toMatchObject({ seen: 3, apiCallsMade: 1 });
    expect(output.items.map((i) => i.name)).toEqual(['Business 1', 'Business 3']);
    expect(output.items.every((i) => i.websiteStatus === 'NO_WEBSITE_DETECTED')).toBe(true);
    expect(requestUrl(fetchMock, 0).searchParams.get('q')).toBe('dhaba in Pune');
  });
});

describe('phrasesForCategory', () => {
  it('starts "All" with one phrase from every category', () => {
    const all = phrasesForCategory('All');
    expect(all.slice(0, 10)).toEqual([
      'restaurant',
      'cafe',
      'hotel',
      'gym',
      'hairdresser',
      'estate agent',
      'coaching',
      'supermarket',
      'interior design',
      'clinic',
    ]);
    expect(new Set(all).size).toBe(all.length);
  });

  it('uses the category text itself for categories it does not know', () => {
    expect(phrasesForCategory('Bakeries')).toEqual(['Bakeries']);
    expect(phrasesForCategory('Cafes')).toEqual(['cafe', 'coffee', 'tea', 'ice cream']);
  });
});

describe('createDiscoveryProvider', () => {
  it('falls back to OpenStreetMap without a Places key and prefers Places with one', () => {
    const verifier = makeVerifier();
    expect(createDiscoveryProvider('', verifier).providerName).toBe('openstreetmap');
    expect(createDiscoveryProvider('AIza-test', verifier).providerName).toBe('places');
  });
});
