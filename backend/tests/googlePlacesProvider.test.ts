import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import { GooglePlacesProvider } from '../src/services/business/googlePlacesProvider.js';
import { WebsiteVerificationService } from '../src/services/website-verification/websiteVerifier.service.js';

describe('GooglePlacesProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('throws 503 PLACES_NOT_CONFIGURED when API key is missing', async () => {
    const provider = new GooglePlacesProvider('');
    expect(provider.isConfigured()).toBe(false);

    await expect(
      provider.searchBusinesses({
        city: 'Surat',
        category: 'Restaurants',
        radiusKm: 10,
        websiteStatus: 'ALL',
        maxResults: 25,
        page: 1,
        pageSize: 12,
      }),
    ).rejects.toThrowError(AppError);
  });

  it('fetches paginated Google Places results and runs live website verification', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            places: [
              {
                id: 'place-ig',
                displayName: { text: 'Royal Spice' },
                formattedAddress: 'Ring Road, Surat, Gujarat 395002',
                nationalPhoneNumber: '098250 11223',
                websiteUri: 'https://www.instagram.com/royalspice',
                googleMapsUri: 'https://maps.google.com/?cid=10',
                rating: 4.5,
                userRatingCount: 150,
              },
            ],
            nextPageToken: 'page-token-2',
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            places: [
              {
                id: 'place-web',
                displayName: { text: 'Aroma Cafe' },
                formattedAddress: 'Vesu, Surat, Gujarat 395007',
                internationalPhoneNumber: '+91 98765 43210',
                websiteUri: 'https://aromacafe.in',
                googleMapsUri: 'https://maps.google.com/?cid=11',
                rating: 4.6,
                userRatingCount: 90,
              },
            ],
          }),
          { status: 200 },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    const probeMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
    const verifier = new WebsiteVerificationService({ fetchImpl: probeMock, backoffBaseMs: 1 });
    const provider = new GooglePlacesProvider('test-places-key', verifier);

    const output = await provider.searchBusinesses({
      city: 'Surat',
      category: 'Restaurants',
      radiusKm: 10,
      websiteStatus: 'ALL',
      maxResults: 25,
      page: 1,
      pageSize: 12,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(probeMock).toHaveBeenCalledTimes(1); // instagram short-circuited without HTTP probe
    expect(output.apiCallsMade).toBe(2);
    expect(output.items).toHaveLength(2);

    const igItem = output.items[0];
    expect(igItem?.websiteStatus).toBe('NO_WEBSITE_DETECTED');
    expect(igItem?.officialWebsite).toBeNull();
    expect(igItem?.evidence.denylistMatched).toBe(true);

    const webItem = output.items[1];
    expect(webItem?.websiteStatus).toBe('WEBSITE_AVAILABLE');
    expect(webItem?.officialWebsite).toBe('https://aromacafe.in/');
    expect(webItem?.evidence.httpStatus).toBe(200);
  });
});
