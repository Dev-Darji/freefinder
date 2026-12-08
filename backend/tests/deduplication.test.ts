import { describe, expect, it } from 'vitest';
import type { BusinessDiscoveryItem } from '@lead-finder/shared';
import { deduplicateDiscoveryResults } from '../src/services/business/deduplication.js';

function makeItem(overrides: Partial<BusinessDiscoveryItem>): BusinessDiscoveryItem {
  return {
    id: overrides.placeId ?? 'place-1',
    placeId: 'place-1',
    name: 'Royal Spice Restaurant',
    category: 'Restaurants',
    address: 'Ring Road, Surat',
    city: 'Surat',
    phone: '+91 98250 11223',
    officialWebsite: null,
    mapLink: 'https://maps.google.com/?cid=1',
    rating: 4.4,
    reviewCount: 100,
    websiteStatus: 'NO_WEBSITE_DETECTED',
    evidence: {
      checkedUrl: null,
      normalisedDomain: null,
      httpStatus: null,
      reason: 'No URL',
      denylistMatched: false,
      checkedAt: '2026-12-08T00:00:00Z',
      sourcesChecked: ['Google Places API'],
    },
    alreadyInLeads: false,
    ...overrides,
  };
}

describe('deduplicateDiscoveryResults', () => {
  it('removes exact placeId duplicates within the same search batch', () => {
    const raw = [
      makeItem({ placeId: 'p-1', name: 'Royal Spice' }),
      makeItem({ placeId: 'p-1', name: 'Royal Spice Duplicate' }),
      makeItem({ placeId: 'p-2', name: 'Aroma Cafe', phone: '+91 98765 00001' }),
    ];

    const result = deduplicateDiscoveryResults(raw, []);
    expect(result.items).toHaveLength(2);
    expect(result.deduplicatedCount).toBe(1);
    expect(result.items.map((i) => i.placeId)).toEqual(['p-1', 'p-2']);
  });

  it('removes fallback duplicates matching normalized phone and name', () => {
    const raw = [
      makeItem({ placeId: 'p-1', name: 'The Royal Spice', phone: '+91 98250-11223' }),
      makeItem({ placeId: 'p-99', name: 'Royal Spice', phone: '09825011223' }),
    ];

    const result = deduplicateDiscoveryResults(raw, []);
    expect(result.items).toHaveLength(1);
    expect(result.deduplicatedCount).toBe(1);
  });

  it('marks items already saved in MongoDB leads by placeId or normalized fallback', () => {
    const raw = [
      makeItem({ placeId: 'saved-place-id', name: 'Alpha Gym', phone: '+91 99999 11111' }),
      makeItem({ placeId: 'new-place-id', name: 'Beta Cafe', phone: '+91 98111 22222' }),
      makeItem({ placeId: 'unsaved-place', name: 'Gamma Salon', phone: '+91 97000 00001' }),
    ];

    const existing = [
      {
        placeId: 'saved-place-id',
        normalizedPhone: '919999911111',
        normalizedName: 'alpha gym',
      },
      {
        placeId: 'different-place-id',
        normalizedPhone: '919811122222',
        normalizedName: 'beta cafe',
      },
    ];

    const result = deduplicateDiscoveryResults(raw, existing);
    expect(result.items).toHaveLength(3);
    expect(result.items[0]?.alreadyInLeads).toBe(true);
    expect(result.items[1]?.alreadyInLeads).toBe(true);
    expect(result.items[2]?.alreadyInLeads).toBe(false);
  });
});
