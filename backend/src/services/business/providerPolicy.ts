import type { BusinessDiscoveryItem, DiscoverySearchRequest } from '@lead-finder/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { LeadDocumentAttrs } from '../../models/Lead.model.js';
import type { SearchDocumentAttrs } from '../../models/Search.model.js';
import { normalizeBusinessName, normalizeLocation, normalizePhoneNumber } from '../../utils/normalize.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function computeProviderExpiryDate(
  fromDate: Date = new Date(),
  ttlDays: number = env.PLACES_CACHE_TTL_DAYS,
): Date {
  const safeDays = Math.min(Math.max(1, ttlDays), 30);
  return new Date(fromDate.getTime() + safeDays * MS_PER_DAY);
}

export function isProviderDataStale(providerDataExpiresAt: Date, now: Date = new Date()): boolean {
  return providerDataExpiresAt.getTime() <= now.getTime();
}

export function assertDailyQuotaAvailable(
  usedToday: number,
  dailyLimit: number,
  requestedCalls = 1,
): void {
  if (usedToday + requestedCalls > dailyLimit) {
    throw new AppError(
      429,
      'PLACES_QUOTA_EXCEEDED',
      `Daily Places API quota reached (${usedToday}/${dailyLimit}). Try again tomorrow or raise PLACES_DAILY_QUOTA_LIMIT.`,
    );
  }
}

export function buildCompliantSearchRecord(params: {
  userId: string;
  workspaceId: string;
  request: DiscoverySearchRequest;
  items: BusinessDiscoveryItem[];
  totalFound: number;
  deduplicatedCount: number;
  nextPageToken: string | null;
  now?: Date;
  ttlDays?: number;
}): Omit<SearchDocumentAttrs, 'createdAt' | 'updatedAt'> {
  const now = params.now ?? new Date();
  const withoutWebsiteCount = params.items.filter(
    (item) => item.websiteStatus === 'NO_WEBSITE_DETECTED',
  ).length;

  return {
    userId: params.userId,
    workspaceId: params.workspaceId,
    city: params.request.city,
    category: params.request.category,
    radiusKm: params.request.radiusKm,
    websiteStatusFilter: params.request.websiteStatus,
    maxResults: params.request.maxResults,
    totalFound: params.totalFound,
    withoutWebsiteCount,
    deduplicatedCount: params.deduplicatedCount,
    nextPageToken: params.nextPageToken,
    cachedItems: params.items,
    expiresAt: computeProviderExpiryDate(now, params.ttlDays),
  };
}

export function buildCompliantLeadAttrs(params: {
  userId: string;
  workspaceId: string;
  item: BusinessDiscoveryItem;
  listId?: string;
  now?: Date;
  ttlDays?: number;
}): Omit<LeadDocumentAttrs, 'createdAt' | 'updatedAt'> {
  const now = params.now ?? new Date();
  const normalizedPhone = normalizePhoneNumber(params.item.phone);
  const normalizedName = normalizeBusinessName(params.item.name);

  return {
    userId: params.userId,
    workspaceId: params.workspaceId,
    placeId: params.item.placeId,
    name: params.item.name,
    normalizedName,
    category: params.item.category,
    address: params.item.address,
    city: params.item.city,
    searchedIn: params.item.searchedIn ? normalizeLocation(params.item.searchedIn) : null,
    phone: params.item.phone,
    normalizedPhone,
    officialWebsite: params.item.officialWebsite,
    mapLink: params.item.mapLink,
    rating: params.item.rating,
    websiteStatus: params.item.websiteStatus,
    websiteEvidence: params.item.evidence,
    eligibility: normalizedPhone ? 'NEEDS_CONSENT' : 'NO_PHONE',
    consentBasis: 'none',
    consentHistory: [
      {
        id: `con-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        basis: 'none',
        recordedAt: now.toISOString(),
        recordedBy: 'System',
        note: normalizedPhone
          ? 'Saved from Places discovery. Public phone is not consent; record opt-in before outreach.'
          : 'No phone number listed on business profile.',
        action: 'checked',
      },
    ],
    leadStatus: 'New',
    statusHistory: [
      {
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromStatus: null,
        toStatus: 'New',
        changedAt: now.toISOString(),
        changedBy: 'Discovery',
      },
    ],
    messageHistory: [],
    listIds: params.listId ? [params.listId] : [],
    notes: '',
    lastContactedAt: null,
    providerSyncedAt: now,
    providerDataExpiresAt: computeProviderExpiryDate(now, params.ttlDays),
  };
}
