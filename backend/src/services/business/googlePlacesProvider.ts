import { z } from 'zod';
import type { BusinessDiscoveryItem, DiscoverySearchRequest } from '@lead-finder/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { extractCityFromAddress } from '../../utils/normalize.js';
import { WebsiteVerificationService } from '../website-verification/websiteVerifier.service.js';
import type {
  BusinessDiscoveryProvider,
  ProviderSearchOutput,
} from './businessProvider.interface.js';

const PlacesApiPlaceSchema = z.object({
  id: z.string(),
  displayName: z.object({ text: z.string() }).optional(),
  formattedAddress: z.string().optional(),
  nationalPhoneNumber: z.string().optional(),
  internationalPhoneNumber: z.string().optional(),
  websiteUri: z.string().optional(),
  googleMapsUri: z.string().optional(),
  rating: z.number().optional(),
  userRatingCount: z.number().int().optional(),
  primaryTypeDisplayName: z.object({ text: z.string() }).optional(),
});

const PlacesApiResponseSchema = z.object({
  places: z.array(PlacesApiPlaceSchema).optional(),
  nextPageToken: z.string().optional(),
});

const PLACES_TEXT_SEARCH_ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';
const PLACES_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.googleMapsUri',
  'places.rating',
  'places.userRatingCount',
  'places.primaryTypeDisplayName',
  'nextPageToken',
].join(',');

export class GooglePlacesProvider implements BusinessDiscoveryProvider {
  public readonly providerName = 'places';
  private readonly apiKey: string;
  private readonly websiteVerifier: WebsiteVerificationService;

  constructor(
    apiKey: string = env.GOOGLE_PLACES_API_KEY,
    websiteVerifier: WebsiteVerificationService = new WebsiteVerificationService(),
  ) {
    this.apiKey = apiKey.trim();
    this.websiteVerifier = websiteVerifier;
  }

  public isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  public async searchBusinesses(request: DiscoverySearchRequest): Promise<ProviderSearchOutput> {
    if (!this.isConfigured()) {
      throw new AppError(
        503,
        'PLACES_NOT_CONFIGURED',
        'Google Places API key is not configured on the backend. Add GOOGLE_PLACES_API_KEY to .env to run live searches.',
      );
    }

    const queryText =
      request.category === 'All'
        ? `local businesses in ${request.city}`
        : `${request.category} in ${request.city}`;

    const rawPlaces: Array<z.infer<typeof PlacesApiPlaceSchema>> = [];
    let pageToken: string | undefined;
    let apiCallsMade = 0;
    const maxPages = Math.min(5, Math.ceil(request.maxResults / 20));

    for (let pageIdx = 0; pageIdx < maxPages; pageIdx += 1) {
      const pageCount = Math.min(20, request.maxResults - rawPlaces.length);
      if (pageCount <= 0) break;

      const bodyPayload: Record<string, unknown> = {
        textQuery: queryText,
        pageSize: pageCount,
      };
      if (pageToken) {
        bodyPayload.pageToken = pageToken;
      }

      const response = await fetch(PLACES_TEXT_SEARCH_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': PLACES_FIELD_MASK,
        },
        body: JSON.stringify(bodyPayload),
      });

      apiCallsMade += 1;

      if (!response.ok) {
        const errorText = await response.text();
        if (response.status === 429) {
          throw new AppError(
            429,
            'PLACES_UPSTREAM_QUOTA',
            'Google Places API rate limit or quota exceeded. Please try again later.',
            errorText,
          );
        }
        throw new AppError(
          502,
          'PLACES_UPSTREAM_ERROR',
          `Google Places API returned HTTP ${response.status}.`,
          errorText,
        );
      }

      const jsonUnknown: unknown = await response.json();
      const parsed = PlacesApiResponseSchema.safeParse(jsonUnknown);
      if (!parsed.success) {
        throw new AppError(
          502,
          'PLACES_INVALID_RESPONSE',
          'Google Places API returned an unexpected payload format.',
          parsed.error.message,
        );
      }

      for (const place of parsed.data.places ?? []) {
        rawPlaces.push(place);
      }

      pageToken = parsed.data.nextPageToken;
      if (!pageToken || rawPlaces.length >= request.maxResults) {
        break;
      }
    }

    const verifications = await this.websiteVerifier.verifyMany(
      rawPlaces.map((p) => ({
        url: p.websiteUri,
        sources: ['Google Places API'],
      })),
      5,
    );

    const collected: BusinessDiscoveryItem[] = rawPlaces.map((place, idx) => {
      const address = place.formattedAddress ?? request.city;
      const phone = place.internationalPhoneNumber ?? place.nationalPhoneNumber ?? null;
      const verification = verifications[idx] ?? {
        websiteStatus: 'INCONCLUSIVE',
        officialWebsite: null,
        evidence: {
          checkedUrl: place.websiteUri ?? null,
          normalisedDomain: null,
          httpStatus: null,
          reason: 'Verification skipped.',
          denylistMatched: false,
          checkedAt: new Date().toISOString(),
          sourcesChecked: ['Google Places API'],
        },
      };

      return {
        id: place.id,
        placeId: place.id,
        name: place.displayName?.text ?? 'Unnamed business',
        category:
          request.category === 'All'
            ? (place.primaryTypeDisplayName?.text ?? 'Local business')
            : request.category,
        address,
        city: extractCityFromAddress(address, request.city),
        phone,
        officialWebsite: verification.officialWebsite,
        mapLink: place.googleMapsUri ?? `https://www.google.com/maps/place/?q=place_id:${place.id}`,
        rating: place.rating ?? null,
        reviewCount: place.userRatingCount ?? null,
        websiteStatus: verification.websiteStatus,
        evidence: verification.evidence,
        alreadyInLeads: false,
      };
    });

    return {
      items: collected,
      nextPageToken: pageToken ?? null,
      apiCallsMade,
    };
  }
}
