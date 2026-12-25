import type {
  AuthUser,
  BusinessDiscoveryItem,
  DiscoveryQuota,
  DiscoverySearchRequest,
  DiscoverySearchResponse,
  RecentSearch,
  RejectBusinessesRequest,
  RejectCount,
  SaveDiscoveredLeadsRequest,
  SaveDiscoveredLeadsResponse,
  UndoRejectRequest,
  VerifyWebsiteRequest,
  VerifyWebsiteResponse,
} from '@lead-finder/shared';
import { BUSINESS_CATEGORIES, isLikelyIndianLandline } from '@lead-finder/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { ApiUsageModel } from '../../models/ApiUsage.model.js';
import { AutopilotProgressModel } from '../../models/Autopilot.model.js';
import { LeadModel } from '../../models/Lead.model.js';
import { RejectedBusinessModel } from '../../models/RejectedBusiness.model.js';
import { SearchModel } from '../../models/Search.model.js';
import { WebsiteVerificationService } from '../website-verification/websiteVerifier.service.js';
import { normalizeBusinessName, normalizePhoneNumber } from '../../utils/normalize.js';
import type { BusinessDiscoveryProvider, ExploreOutput } from './businessProvider.interface.js';
import {
  buildFallbackIdentityKey,
  deduplicateDiscoveryResults,
  type ExistingLeadIdentity,
} from './deduplication.js';
import { GooglePlacesProvider } from './googlePlacesProvider.js';
import { OpenStreetMapProvider } from './openStreetMapProvider.js';
import { rememberRejected } from './rejectedBusinesses.js';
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
  /** Businesses the user removed; they are left out of every search. */
  findRejectedIdentities?(userId: string, workspaceId: string): Promise<ExistingLeadIdentity[]>;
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

  public async findRejectedIdentities(
    userId: string,
    workspaceId: string,
  ): Promise<ExistingLeadIdentity[]> {
    return RejectedBusinessModel.find(
      { userId, workspaceId },
      { _id: 0, placeId: 1, normalizedPhone: 1, normalizedName: 1 },
    ).lean();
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

/** Requests one autopilot run may make; free searches run at about one per second. */
const EXPLORE_CALL_BUDGET = { openstreetmap: 60, places: 15 } as const;
/** A fully searched location is looked at again after this long, as listings change. */
const EXPLORE_REVISIT_MS = 30 * 24 * 60 * 60 * 1000;

export interface ExploreOutcome {
  items: BusinessDiscoveryItem[];
  found: number;
  withoutWebsite: number;
  alreadyInLeads: number;
  noPhone: number;
  locations: string[];
  exhausted: boolean;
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

  private async dropRejected(
    auth: AuthUser,
    items: readonly BusinessDiscoveryItem[],
  ): Promise<BusinessDiscoveryItem[]> {
    const rejected =
      (await this.storage.findRejectedIdentities?.(auth.userId, auth.workspaceId)) ?? [];
    const places = new Set(rejected.map((r) => r.placeId));
    const keys = new Set(rejected.map((r) => `${r.normalizedPhone}::${r.normalizedName}`));
    return items.filter((item) => {
      const key = buildFallbackIdentityKey(item.phone, item.name);
      return !places.has(item.placeId) && !(key && keys.has(key));
    });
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
      (await this.dropRejected(auth, providerOutput.items)).map((item) => ({
        ...item,
        searchedIn: request.city,
      })),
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

  /**
   * Autopilot's search. Goes through every search phrase of each location in turn and
   * remembers where it stopped, so each run covers new ground instead of repeating the
   * last one. Returns up to `target` businesses with a phone, no website, and a number
   * that is not in the workspace's leads yet.
   */
  public async explore(
    auth: AuthUser,
    params: { locations: readonly string[]; category: string; target: number },
  ): Promise<ExploreOutcome> {
    const { category, target } = params;
    const provider = await this.getProviderForAuth(auth);
    const isPlaces = provider.providerName === 'places';
    const phrases =
      provider.explorePhrases?.(category) ??
      (category === 'All' ? BUSINESS_CATEGORIES.map((c) => c.label) : [category]);
    const budget = EXPLORE_CALL_BUDGET[isPlaces ? 'places' : 'openstreetmap'];

    const { dateKey, monthKey } = getDateKeys();
    const scope = { userId: auth.userId, workspaceId: auth.workspaceId };
    const { usedToday } = await this.storage.getUsageCounts(
      auth.userId,
      auth.workspaceId,
      dateKey,
      monthKey,
    );
    assertDailyQuotaAvailable(usedToday, this.dailyQuotaLimit, 1);

    const known = await this.storage.findExistingLeadIdentities(auth.userId, auth.workspaceId);
    const knownPlaces = new Set(known.map((l) => l.placeId));
    const knownPhones = new Set(known.map((l) => l.normalizedPhone));
    const rejected =
      (await this.storage.findRejectedIdentities?.(auth.userId, auth.workspaceId)) ?? [];
    const rejectedPlaces = new Set(rejected.map((r) => r.placeId));
    const rejectedPhones = new Set(rejected.map((r) => r.normalizedPhone));
    const seenPlaces = new Set<string>();
    const outcome: ExploreOutcome = {
      items: [],
      found: 0,
      withoutWebsite: 0,
      alreadyInLeads: 0,
      noPhone: 0,
      locations: [],
      exhausted: false,
    };
    let calls = 0;
    let failure: Error | null = null;
    const stopped = () =>
      failure !== null ||
      outcome.items.length >= target ||
      calls >= budget ||
      (isPlaces && usedToday + calls >= this.dailyQuotaLimit);

    const searchPhrase = async (phrase: string, city: string): Promise<ExploreOutput> => {
      if (provider.explorePhrase) return provider.explorePhrase(phrase, city, category);
      const result = await provider.searchBusinesses({
        city,
        category: phrase,
        radiusKm: 10,
        websiteStatus: 'ALL',
        maxResults: 50,
        page: 1,
        pageSize: 50,
      });
      return {
        items: result.items.filter((i) => i.websiteStatus === 'NO_WEBSITE_DETECTED'),
        seen: result.items.length,
        apiCallsMade: result.apiCallsMade,
      };
    };

    for (const location of params.locations) {
      if (stopped()) break;
      const key = { ...scope, location: location.trim().toLowerCase(), category };
      const progress = await AutopilotProgressModel.findOne(key).lean();
      const finishedAt = progress?.finishedAt?.getTime() ?? null;
      if (finishedAt !== null && Date.now() - finishedAt < EXPLORE_REVISIT_MS) continue;

      outcome.locations.push(location);
      let step = finishedAt === null ? (progress?.nextStep ?? 0) : 0;
      while (step < phrases.length && !stopped()) {
        let output: ExploreOutput;
        try {
          output = await searchPhrase(phrases[step] ?? category, location);
        } catch (err) {
          failure = err instanceof Error ? err : new Error('Search failed.');
          break;
        }
        calls += Math.max(1, output.apiCallsMade);
        outcome.found += output.seen;

        let leftOver = false;
        // Mobiles first: landlines are rarely on WhatsApp.
        const landline = (i: BusinessDiscoveryItem) =>
          Number(isLikelyIndianLandline(normalizePhoneNumber(i.phone) ?? ''));
        for (const item of [...output.items].sort((a, b) => landline(a) - landline(b))) {
          if (seenPlaces.has(item.placeId)) continue;
          const phone = normalizePhoneNumber(item.phone);
          if (rejectedPlaces.has(item.placeId) || (phone !== null && rejectedPhones.has(phone))) {
            continue;
          }
          const isKnown =
            knownPlaces.has(item.placeId) || (phone !== null && knownPhones.has(phone));
          if (!isKnown && phone !== null && outcome.items.length >= target) {
            leftOver = true;
            continue;
          }
          seenPlaces.add(item.placeId);
          outcome.withoutWebsite += 1;
          if (isKnown) outcome.alreadyInLeads += 1;
          else if (phone === null) outcome.noPhone += 1;
          else {
            knownPhones.add(phone);
            outcome.items.push({ ...item, searchedIn: location });
          }
        }
        // More than asked for: search this phrase again next time to pick up the rest.
        if (!leftOver) step += 1;
      }
      await AutopilotProgressModel.updateOne(
        key,
        {
          $set: { nextStep: step, finishedAt: step >= phrases.length ? new Date() : null },
        },
        { upsert: true },
      );
    }

    if (calls > 0 || failure !== null) {
      await this.storage.recordUsage({
        ...scope,
        operation: DiscoveryService.usageOperation(provider),
        requestCount: isPlaces ? Math.max(1, calls) : 1,
        dateKey,
        monthKey,
        status: failure === null ? 'success' : 'error',
        ...(failure === null
          ? {}
          : { errorCode: failure instanceof AppError ? failure.code : 'EXPLORE_ERROR' }),
      });
    }
    // Keep what was found before a failure; only a run with nothing to show reports it.
    if (failure !== null && outcome.items.length === 0) throw failure;
    outcome.exhausted = outcome.items.length === 0 && !stopped();
    return outcome;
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

  public async rejectBusinesses(
    auth: AuthUser,
    payload: RejectBusinessesRequest,
  ): Promise<RejectCount> {
    await rememberRejected(
      auth,
      payload.items.map((item) => ({
        placeId: item.placeId,
        normalizedPhone: normalizePhoneNumber(item.phone),
        normalizedName: normalizeBusinessName(item.name),
      })),
    );
    return { count: payload.items.length };
  }

  public async undoReject(auth: AuthUser, payload: UndoRejectRequest): Promise<RejectCount> {
    const res = await RejectedBusinessModel.deleteMany({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      placeId: { $in: payload.placeIds },
    });
    return { count: res.deletedCount };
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
    const hasMore = startIdx + pageSize < refreshedItems.length;
    // Dropped after paging: removing a business must not shift the next page and skip others.
    const pagedItems = await this.dropRejected(
      auth,
      refreshedItems.slice(startIdx, startIdx + pageSize),
    );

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
