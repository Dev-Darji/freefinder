import type { BusinessDiscoveryItem } from '@lead-finder/shared';
import { normalizeBusinessName, normalizePhoneNumber } from '../../utils/normalize.js';

export interface ExistingLeadIdentity {
  placeId: string;
  normalizedPhone: string | null;
  normalizedName: string;
}

export interface DeduplicationResult {
  items: BusinessDiscoveryItem[];
  deduplicatedCount: number;
}

export function buildFallbackIdentityKey(
  phone: string | null | undefined,
  name: string,
): string | null {
  const normPhone = normalizePhoneNumber(phone);
  if (!normPhone) return null;
  const normName = normalizeBusinessName(name);
  if (!normName) return null;
  return `${normPhone}::${normName}`;
}

export function deduplicateDiscoveryResults(
  rawItems: readonly BusinessDiscoveryItem[],
  existingLeads: readonly ExistingLeadIdentity[],
): DeduplicationResult {
  const existingPlaceIds = new Set(existingLeads.map((l) => l.placeId));
  const existingFallbackKeys = new Set<string>();
  for (const lead of existingLeads) {
    if (lead.normalizedPhone && lead.normalizedName) {
      existingFallbackKeys.add(`${lead.normalizedPhone}::${lead.normalizedName}`);
    }
  }

  const seenBatchPlaceIds = new Set<string>();
  const seenBatchFallbackKeys = new Set<string>();
  const items: BusinessDiscoveryItem[] = [];
  let deduplicatedCount = 0;

  for (const item of rawItems) {
    if (seenBatchPlaceIds.has(item.placeId)) {
      deduplicatedCount += 1;
      continue;
    }

    const fallbackKey = buildFallbackIdentityKey(item.phone, item.name);
    if (fallbackKey && seenBatchFallbackKeys.has(fallbackKey)) {
      deduplicatedCount += 1;
      continue;
    }

    seenBatchPlaceIds.add(item.placeId);
    if (fallbackKey) {
      seenBatchFallbackKeys.add(fallbackKey);
    }

    const alreadyInLeads =
      existingPlaceIds.has(item.placeId) ||
      (fallbackKey !== null && existingFallbackKeys.has(fallbackKey));

    items.push({
      ...item,
      alreadyInLeads,
    });
  }

  return { items, deduplicatedCount };
}
