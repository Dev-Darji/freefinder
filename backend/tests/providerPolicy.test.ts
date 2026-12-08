import { describe, expect, it } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import {
  assertDailyQuotaAvailable,
  buildCompliantLeadAttrs,
  computeProviderExpiryDate,
  isProviderDataStale,
} from '../src/services/business/providerPolicy.js';

describe('providerPolicy compliance rules', () => {
  it('caps Places provider cache expiry to at most 30 days', () => {
    const base = new Date('2026-12-01T00:00:00.000Z');
    const exp = computeProviderExpiryDate(base, 90);
    const diffDays = (exp.getTime() - base.getTime()) / (24 * 60 * 60 * 1000);
    expect(diffDays).toBe(30);
  });

  it('detects stale provider attributes after expiry', () => {
    const expiry = new Date('2026-12-10T00:00:00.000Z');
    expect(isProviderDataStale(expiry, new Date('2026-12-09T23:59:59.000Z'))).toBe(false);
    expect(isProviderDataStale(expiry, new Date('2026-12-10T00:00:00.000Z'))).toBe(true);
  });

  it('enforces daily quota limits', () => {
    expect(() => assertDailyQuotaAvailable(249, 250, 1)).not.toThrow();
    expect(() => assertDailyQuotaAvailable(250, 250, 1)).toThrow(AppError);
  });

  it('never marks a public phone listing as ELIGIBLE consent automatically', () => {
    const withPhone = buildCompliantLeadAttrs({
      userId: 'u-1',
      workspaceId: 'w-1',
      item: {
        id: 'p-1',
        placeId: 'p-1',
        name: 'Royal Spice',
        category: 'Restaurants',
        address: 'Surat',
        city: 'Surat',
        phone: '+91 98250 11223',
        officialWebsite: null,
        mapLink: 'https://maps.google.com/?cid=1',
        rating: 4.5,
        reviewCount: 20,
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
      },
    });

    expect(withPhone.eligibility).toBe('NEEDS_CONSENT');
    expect(withPhone.consentBasis).toBe('none');
    expect(withPhone.placeId).toBe('p-1');
    expect(withPhone.providerDataExpiresAt.getTime()).toBeGreaterThan(
      withPhone.providerSyncedAt.getTime(),
    );

    const withoutPhone = buildCompliantLeadAttrs({
      userId: 'u-1',
      workspaceId: 'w-1',
      item: {
        id: 'p-2',
        placeId: 'p-2',
        name: 'No Phone Cafe',
        category: 'Cafes',
        address: 'Surat',
        city: 'Surat',
        phone: null,
        officialWebsite: null,
        mapLink: 'https://maps.google.com/?cid=2',
        rating: null,
        reviewCount: null,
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
      },
    });

    expect(withoutPhone.eligibility).toBe('NO_PHONE');
  });
});
