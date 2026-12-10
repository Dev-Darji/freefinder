import type {
  AuthUser,
  BusinessDiscoveryItem,
  DiscoveryQuota,
  DiscoverySearchRequest,
  DiscoverySearchResponse,
  RecentSearch,
  SaveDiscoveredLeadsRequest,
  SaveDiscoveredLeadsResponse,
  VerifyWebsiteRequest,
  VerifyWebsiteResponse,
} from '@lead-finder/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { ApiUsageModel } from '../../models/ApiUsage.model.js';
import { LeadModel } from '../../models/Lead.model.js';
import { SearchModel } from '../../models/Search.model.js';
import { WebsiteVerificationService } from '../website-verification/websiteVerifier.service.js';
import type { BusinessDiscoveryProvider } from './businessProvider.interface.js';
import {
  buildFallbackIdentityKey,
  deduplicateDiscoveryResults,
  type ExistingLeadIdentity,
} from './deduplication.js';
import { GooglePlacesProvider } from './googlePlacesProvider.js';
import { OpenStreetMapProvider } from './openStreetMapProvider.js';
import { resolveWorkspaceCredentials } from '../settings/settings.service.js';
import {
  assertDailyQuotaAvailable,
  buildCompliantLeadAttrs,
  buildCompliantSearchRecord,
} from './providerPolicy.js';

export interface DiscoveryStorageAdapter {
  getUsageCounts(
    userId: string,
    workspaceId: string,
    dateKey: string,
    monthKey: string,
  ): Promise<{ usedToday: number; usedThisMonth: number }>;
  recordUsage(entry: {
    userId: string;
    workspaceId: string;
    operation: string;
    requestCount: number;
    dateKey: string;
    monthKey: string;
    status: 'success' | 'error';
    errorCode?: string;
  }): Promise<void>;
  findExistingLeadIdentities(userId: string, workspaceId: string): Promise<ExistingLeadIdentity[]>;
  saveSearchSnapshot(params: {
    userId: string;
    workspaceId: string;
    request: DiscoverySearchRequest;
    items: BusinessDiscoveryItem[];
    totalFound: number;
    deduplicatedCount: number;
    nextPageToken: string | null;
  }): Promise<string>;
  getRecentSearches(userId: string, workspaceId: string, limit: number): Promise<RecentSearch[]>;
  getSearchSnapshotById(
    userId: string,
    workspaceId: string,
    searchId: string,
  ): Promise<{
    items: BusinessDiscoveryItem[];
    totalFound: number;
    deduplicatedCount: number;
    nextPageToken: string | null;
  } | null>;
  insertLeadIfNew(params: {
    userId: string;
    workspaceId: string;
    item: BusinessDiscoveryItem;
    listId?: string;
  }): Promise<'saved' | 'duplicate'>;
  updateLeadWebsiteVerification?(params: {
    userId: string;
    workspaceId: string;
    leadId: string;
    result: VerifyWebsiteResponse;
  }): Promise<void>;
}

class MongooseDiscoveryStorageAdapter implements DiscoveryStorageAdapter {
  public async getUsageCounts(
    userId: string,
    workspaceId: string,
    dateKey: string,
    monthKey: string,
  ): Promise<{ usedToday: number; usedThisMonth: number }> {
    const [dailyAgg, monthlyAgg] = await Promise.all([
      ApiUsageModel.aggregate<{ total: number }>([
        { $match: { userId, workspaceId, provider: 'places', dateKey } },
        { $group: { _id: null, total: { $sum: '$requestCount' } } },
      ]),
      ApiUsageModel.aggregate<{ total: number }>([
        { $match: { userId, workspaceId, provider: 'places', monthKey } },
        { $group: { _id: null, total: { $sum: '$requestCount' } } },
      ]),
    ]);

    return {
      usedToday: dailyAgg[0]?.total ?? 0,
      usedThisMonth: monthlyAgg[0]?.total ?? 0,
    };
  }

  public async recordUsage(entry: {
    userId: string;
    workspaceId: string;
    operation: string;
    requestCount: number;
    dateKey: string;
    monthKey: string;
    status: 'success' | 'error';
    errorCode?: string;
  }): Promise<void> {
    await ApiUsageModel.create({
      ...entry,
      provider: 'places',
    });
  }

  public async findExistingLeadIdentities(
    userId: string,
    workspaceId: string,
  ): Promise<ExistingLeadIdentity[]> {
    const rows = await LeadModel.find(
      { userId, workspaceId },
      { placeId: 1, normalizedPhone: 1, normalizedName: 1 },
    ).lean();
    return rows.map((r) => ({
      placeId: r.placeId,
      normalizedPhone: r.normalizedPhone,
      normalizedName: r.normalizedName,
    }));
  }

  public async saveSearchSnapshot(params: {
    userId: string;
    workspaceId: string;
    request: DiscoverySearchRequest;
    items: BusinessDiscoveryItem[];
    totalFound: number;
    deduplicatedCount: number;
    nextPageToken: string | null;
  }): Promise<string> {
    const compliantDoc = buildCompliantSearchRecord(params);
    const created = await SearchModel.create(compliantDoc);
    return String(created._id);
  }

  public async getRecentSearches(
    userId: string,
    workspaceId: string,
    limit: number,
  ): Promise<RecentSearch[]> {
    const docs = await SearchModel.find({ userId, workspaceId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return docs.map((d) => ({
      id: String(d._id),
      city: d.city,
      category: d.category,
      radiusKm: d.radiusKm,
      resultCount: d.totalFound,
      withoutWebsiteCount: d.withoutWebsiteCount,
      searchedAt: d.createdAt.toISOString(),
    }));
  }

  public async getSearchSnapshotById(
    userId: string,
    workspaceId: string,
    searchId: string,
  ): Promise<{
    items: BusinessDiscoveryItem[];
    totalFound: number;
    deduplicatedCount: number;
    nextPageToken: string | null;
  } | null> {
    const doc = await SearchModel.findOne({ _id: searchId, userId, workspaceId }).lean();
    if (!doc) return null;
    return {
      items: doc.cachedItems,
      totalFound: doc.totalFound,
      deduplicatedCount: doc.deduplicatedCount,
      nextPageToken: doc.nextPageToken,
    };
  }

  public async insertLeadIfNew(params: {
    userId: string;
    workspaceId: string;
    item: BusinessDiscoveryItem;
    listId?: string;
  }): Promise<'saved' | 'duplicate'> {
    const attrs = buildCompliantLeadAttrs(params);

    const existing = await LeadModel.findOne({
      userId: params.userId,
      workspaceId: params.workspaceId,
      $or: [
        { placeId: attrs.placeId },
        ...(attrs.normalizedPhone
          ? [
              {
                normalizedPhone: attrs.normalizedPhone,
                normalizedName: attrs.normalizedName,
              },
            ]
          : []),
      ],
    })
      .select({ _id: 1 })
      .lean();

    if (existing) {
      return 'duplicate';
    }

    await LeadModel.create(attrs);
    return 'saved';
  }

  public async updateLeadWebsiteVerification(params: {
    userId: string;
    workspaceId: string;
    leadId: string;
    result: VerifyWebsiteResponse;
  }): Promise<void> {
    await LeadModel.updateOne(
      { _id: params.leadId, userId: params.userId, workspaceId: params.workspaceId },
      {
        $set: {
          websiteStatus: params.result.websiteStatus,
          officialWebsite: params.result.officialWebsite,
          websiteEvidence: params.result.evidence,
        },
      },
    );
  }
}

/** Google Places when a key is set, otherwise free OpenStreetMap search. */
export function createDiscoveryProvider(
  placesApiKey: string,
  websiteVerifier: WebsiteVerificationService,
): BusinessDiscoveryProvider {
  const places = new GooglePlacesProvider(placesApiKey, websiteVerifier);
  return places.isConfigured() ? places : new OpenStreetMapProvider({ websiteVerifier });
}

function getDateKeys(now: Date = new Date()): { dateKey: string; monthKey: string } {
  const iso = now.toISOString();
  return {
    dateKey: iso.slice(0, 10),
    monthKey: iso.slice(0, 7),
  };
}

export class DiscoveryService {
  private readonly provider: BusinessDiscoveryProvider;
  private readonly hasExplicitProvider: boolean;
  private readonly storage: DiscoveryStorageAdapter;
  private readonly dailyQuotaLimit: number;
  private readonly websiteVerifier: WebsiteVerificationService;

  constructor(
    provider?: BusinessDiscoveryProvider,
    storage: DiscoveryStorageAdapter = new MongooseDiscoveryStorageAdapter(),
    dailyQuotaLimit: number = env.PLACES_DAILY_QUOTA_LIMIT,
    websiteVerifier: WebsiteVerificationService = new WebsiteVerificationService(),
  ) {
    this.hasExplicitProvider = Boolean(provider);
    this.provider = provider ?? createDiscoveryProvider(env.GOOGLE_PLACES_API_KEY, websiteVerifier);
    this.storage = storage;
    this.dailyQuotaLimit = dailyQuotaLimit;
    this.websiteVerifier = websiteVerifier;
  }

  private async getProviderForAuth(auth: AuthUser): Promise<BusinessDiscoveryProvider> {
    if (this.hasExplicitProvider) {
      return this.provider;
    }
    const creds = await resolveWorkspaceCredentials(auth);
    return createDiscoveryProvider(creds.placesApiKey, this.websiteVerifier);
  }

  private static usageOperation(provider: BusinessDiscoveryProvider): string {
    return provider.providerName === 'places' ? 'places:searchText' : 'osm:nominatimSearch';
  }

  public async search(
    auth: AuthUser,
    request: DiscoverySearchRequest,
  ): Promise<DiscoverySearchResponse> {
    const { dateKey, monthKey } = getDateKeys();
    const { usedToday } = await this.storage.getUsageCounts(
      auth.userId,
      auth.workspaceId,
      dateKey,
      monthKey,
    );

    const estimatedApiRequests = Math.max(1, Math.ceil(request.maxResults / 20));
    assertDailyQuotaAvailable(usedToday, this.dailyQuotaLimit, 1);

    const activeProvider = await this.getProviderForAuth(auth);

    let providerOutput;
    let quotaCost = 1;
    try {
      providerOutput = await activeProvider.searchBusinesses(request);
      // Paid Places calls count one by one; a free OpenStreetMap search counts once.
      quotaCost =
        activeProvider.providerName === 'places' ? Math.max(1, providerOutput.apiCallsMade) : 1;
      await this.storage.recordUsage({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        operation: DiscoveryService.usageOperation(activeProvider),
        requestCount: quotaCost,
        dateKey,
        monthKey,
        status: 'success',
      });
    } catch (err) {
      const errorCode = err instanceof AppError ? err.code : 'PLACES_ERROR';
      await this.storage.recordUsage({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        operation: DiscoveryService.usageOperation(activeProvider),
        requestCount: 1,
        dateKey,
        monthKey,
        status: 'error',
        errorCode,
      });
      throw err;
    }

    const existingIdentities = await this.storage.findExistingLeadIdentities(
      auth.userId,
      auth.workspaceId,
    );

    const { items: dedupedItems, deduplicatedCount } = deduplicateDiscoveryResults(
      providerOutput.items,
      existingIdentities,
    );

    const filteredItems =
      request.websiteStatus === 'ALL'
        ? dedupedItems
        : dedupedItems.filter((item) => item.websiteStatus === request.websiteStatus);

    const totalFound = filteredItems.length;
    const startIdx = (request.page - 1) * request.pageSize;
    const pagedItems = filteredItems.slice(startIdx, startIdx + request.pageSize);
    const hasMore = startIdx + pagedItems.length < totalFound;

    const searchId = await this.storage.saveSearchSnapshot({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      request,
      items: filteredItems,
      totalFound,
      deduplicatedCount,
      nextPageToken: providerOutput.nextPageToken,
    });

    return {
      searchId,
      items: pagedItems,
      page: request.page,
      pageSize: request.pageSize,
      totalFound,
      hasMore,
      nextPageToken: providerOutput.nextPageToken,
      deduplicatedCount,
      estimatedApiRequests,
      quotaUsedToday: usedToday + quotaCost,
      quotaLimitDaily: this.dailyQuotaLimit,
    };
  }

  public async saveDiscoveredLeads(
    auth: AuthUser,
    payload: SaveDiscoveredLeadsRequest,
  ): Promise<SaveDiscoveredLeadsResponse> {
    let savedCount = 0;
    let skippedDuplicates = 0;
    const savedPlaceIds: string[] = [];

    const seenPlaceIds = new Set<string>();
    const seenFallbacks = new Set<string>();

    for (const item of payload.items) {
      const fallback = buildFallbackIdentityKey(item.phone, item.name);
      if (seenPlaceIds.has(item.placeId) || (fallback && seenFallbacks.has(fallback))) {
        skippedDuplicates += 1;
        continue;
      }
      seenPlaceIds.add(item.placeId);
      if (fallback) seenFallbacks.add(fallback);

      const outcome = await this.storage.insertLeadIfNew({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        item,
        listId: payload.listId,
      });

      if (outcome === 'saved') {
        savedCount += 1;
        savedPlaceIds.push(item.placeId);
      } else {
        skippedDuplicates += 1;
      }
    }

    return {
      savedCount,
      skippedDuplicates,
      savedPlaceIds,
    };
  }

  public async getRecentSearches(auth: AuthUser): Promise<RecentSearch[]> {
    return this.storage.getRecentSearches(auth.userId, auth.workspaceId, 8);
  }

  public async getSearchPage(
    auth: AuthUser,
    searchId: string,
    page: number,
    pageSize: number,
  ): Promise<DiscoverySearchResponse> {
    const snapshot = await this.storage.getSearchSnapshotById(
      auth.userId,
      auth.workspaceId,
      searchId,
    );
    if (!snapshot) {
      throw new AppError(404, 'SEARCH_NOT_FOUND', 'Search snapshot not found or expired.');
    }

    const existingIdentities = await this.storage.findExistingLeadIdentities(
      auth.userId,
      auth.workspaceId,
    );
    const { items: refreshedItems } = deduplicateDiscoveryResults(
      snapshot.items,
      existingIdentities,
    );

    const startIdx = (page - 1) * pageSize;
    const pagedItems = refreshedItems.slice(startIdx, startIdx + pageSize);
    const hasMore = startIdx + pagedItems.length < refreshedItems.length;

    const { dateKey, monthKey } = getDateKeys();
    const { usedToday } = await this.storage.getUsageCounts(
      auth.userId,
      auth.workspaceId,
      dateKey,
      monthKey,
    );

    return {
      searchId,
      items: pagedItems,
      page,
      pageSize,
      totalFound: refreshedItems.length,
      hasMore,
      nextPageToken: snapshot.nextPageToken,
      deduplicatedCount: snapshot.deduplicatedCount,
      estimatedApiRequests: 0,
      quotaUsedToday: usedToday,
      quotaLimitDaily: this.dailyQuotaLimit,
    };
  }

  public async getQuotaSummary(auth: AuthUser): Promise<DiscoveryQuota> {
    const { dateKey, monthKey } = getDateKeys();
    const [{ usedToday, usedThisMonth }, activeProvider] = await Promise.all([
      this.storage.getUsageCounts(auth.userId, auth.workspaceId, dateKey, monthKey),
      this.getProviderForAuth(auth),
    ]);
    return {
      provider: activeProvider.providerName === 'openstreetmap' ? 'openstreetmap' : 'places',
      usedToday,
      dailyLimit: this.dailyQuotaLimit,
      usedThisMonth,
      configured: activeProvider.isConfigured(),
    };
  }

  public async verifyWebsite(
    auth: AuthUser,
    payload: VerifyWebsiteRequest,
  ): Promise<VerifyWebsiteResponse> {
    const result = await this.websiteVerifier.verifyWebsite(payload.url, ['Manual Re-check']);
    if (payload.leadId && this.storage.updateLeadWebsiteVerification) {
      await this.storage.updateLeadWebsiteVerification({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        leadId: payload.leadId,
        result,
      });
    }
    return result;
  }
}
