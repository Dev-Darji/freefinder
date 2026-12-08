import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type {
  BusinessDiscoveryItem,
  DiscoverySearchRequest,
  RecentSearch,
} from '@lead-finder/shared';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { WebsiteVerificationService } from '../src/services/website-verification/websiteVerifier.service.js';
import type { BusinessDiscoveryProvider } from '../src/services/business/businessProvider.interface.js';
import type { ExistingLeadIdentity } from '../src/services/business/deduplication.js';
import {
  DiscoveryService,
  type DiscoveryStorageAdapter,
} from '../src/services/business/discovery.service.js';
import { buildCompliantLeadAttrs } from '../src/services/business/providerPolicy.js';

function createFakeItem(
  index: number,
  overrides: Partial<BusinessDiscoveryItem> = {},
): BusinessDiscoveryItem {
  return {
    id: `place-${index}`,
    placeId: `place-${index}`,
    name: `Business ${index}`,
    category: 'Restaurants',
    address: `Road ${index}, Surat, Gujarat 395007`,
    city: 'Surat',
    phone: `+91 98250 0000${index}`,
    officialWebsite: null,
    mapLink: `https://maps.google.com/?cid=${index}`,
    rating: 4.3,
    reviewCount: 40 + index,
    websiteStatus: 'NO_WEBSITE_DETECTED',
    evidence: {
      checkedUrl: null,
      normalisedDomain: null,
      httpStatus: null,
      reason: 'No URL returned by provider',
      denylistMatched: false,
      checkedAt: '2026-12-08T00:00:00Z',
      sourcesChecked: ['Google Places API'],
    },
    alreadyInLeads: false,
    ...overrides,
  };
}

class InMemoryDiscoveryStorage implements DiscoveryStorageAdapter {
  public usageToday = 0;
  public usageMonth = 0;
  public savedLeads: Array<{
    placeId: string;
    normalizedPhone: string | null;
    normalizedName: string;
  }> = [];
  public searches: Map<
    string,
    {
      city: string;
      category: string;
      radiusKm: number;
      items: BusinessDiscoveryItem[];
      totalFound: number;
      withoutWebsiteCount: number;
      deduplicatedCount: number;
      nextPageToken: string | null;
      searchedAt: string;
    }
  > = new Map();

  public getUsageCounts() {
    return Promise.resolve({
      usedToday: this.usageToday,
      usedThisMonth: this.usageMonth,
    });
  }

  public recordUsage(entry: { requestCount: number; status: 'success' | 'error' }) {
    this.usageToday += entry.requestCount;
    this.usageMonth += entry.requestCount;
    return Promise.resolve();
  }

  public findExistingLeadIdentities(): Promise<ExistingLeadIdentity[]> {
    return Promise.resolve(this.savedLeads);
  }

  public saveSearchSnapshot(params: {
    request: DiscoverySearchRequest;
    items: BusinessDiscoveryItem[];
    totalFound: number;
    deduplicatedCount: number;
    nextPageToken: string | null;
  }): Promise<string> {
    const id = `search-${this.searches.size + 1}`;
    this.searches.set(id, {
      city: params.request.city,
      category: params.request.category,
      radiusKm: params.request.radiusKm,
      items: params.items,
      totalFound: params.totalFound,
      withoutWebsiteCount: params.items.filter((i) => i.websiteStatus === 'NO_WEBSITE_DETECTED')
        .length,
      deduplicatedCount: params.deduplicatedCount,
      nextPageToken: params.nextPageToken,
      searchedAt: new Date().toISOString(),
    });
    return Promise.resolve(id);
  }

  public getRecentSearches(
    _userId: string,
    _workspaceId: string,
    limit: number,
  ): Promise<RecentSearch[]> {
    const list: RecentSearch[] = [];
    for (const [id, s] of this.searches.entries()) {
      list.push({
        id,
        city: s.city,
        category: s.category,
        radiusKm: s.radiusKm,
        resultCount: s.totalFound,
        withoutWebsiteCount: s.withoutWebsiteCount,
        searchedAt: s.searchedAt,
      });
    }
    return Promise.resolve(list.reverse().slice(0, limit));
  }

  public getSearchSnapshotById(_userId: string, _workspaceId: string, searchId: string) {
    const found = this.searches.get(searchId);
    if (!found) return Promise.resolve(null);
    return Promise.resolve({
      items: found.items,
      totalFound: found.totalFound,
      deduplicatedCount: found.deduplicatedCount,
      nextPageToken: found.nextPageToken,
    });
  }

  public insertLeadIfNew(params: {
    userId: string;
    workspaceId: string;
    item: BusinessDiscoveryItem;
  }): Promise<'saved' | 'duplicate'> {
    const attrs = buildCompliantLeadAttrs(params);
    const exists = this.savedLeads.some(
      (l) =>
        l.placeId === attrs.placeId ||
        (attrs.normalizedPhone !== null &&
          l.normalizedPhone === attrs.normalizedPhone &&
          l.normalizedName === attrs.normalizedName),
    );
    if (exists) return Promise.resolve('duplicate');
    this.savedLeads.push({
      placeId: attrs.placeId,
      normalizedPhone: attrs.normalizedPhone,
      normalizedName: attrs.normalizedName,
    });
    return Promise.resolve('saved');
  }
}

describe('Discovery API integration (mocked Places provider & storage)', () => {
  function setupTestApp(quotaLimit = 10) {
    const storage = new InMemoryDiscoveryStorage();
    const provider: BusinessDiscoveryProvider = {
      providerName: 'places',
      isConfigured: () => true,
      searchBusinesses: () =>
        Promise.resolve({
          items: [
            createFakeItem(1),
            createFakeItem(1), // duplicate placeId in batch
            createFakeItem(2),
            createFakeItem(3),
            createFakeItem(4, {
              websiteStatus: 'WEBSITE_AVAILABLE',
              officialWebsite: 'https://biz4.in',
            }),
          ],
          nextPageToken: null,
          apiCallsMade: 1,
        }),
    };
    const verifier = new WebsiteVerificationService({
      fetchImpl: () => Promise.resolve(new Response(null, { status: 503 })),
      maxRetries: 1,
      backoffBaseMs: 1,
    });
    const discoveryService = new DiscoveryService(provider, storage, quotaLimit, verifier);
    const app = createApp({ discoveryService });
    return { app, storage };
  }

  it('rejects unauthenticated discovery calls and supports cookie + Bearer/refresh auth', async () => {
    const { app } = setupTestApp();

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);

    const unauth = await request(app).post('/api/discovery/search').send({
      city: 'Surat',
      category: 'Restaurants',
      radiusKm: 10,
      websiteStatus: 'ALL',
      maxResults: 25,
    });
    expect(unauth.status).toBe(401);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: env.WORKSPACE_ADMIN_EMAIL,
      password: env.WORKSPACE_ADMIN_PASSWORD,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers['set-cookie']).toBeDefined();

    const loginBody = loginRes.body as {
      data: {
        user: { email: string };
        tokens: { accessToken: string; refreshToken: string };
      };
    };
    expect(loginBody.data.tokens.accessToken).toBeTruthy();
    expect(loginBody.data.tokens.refreshToken).toBeTruthy();

    // Bearer token auth works without cookies (Capacitor/APK readiness)
    const bearerMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginBody.data.tokens.accessToken}`);
    expect(bearerMe.status).toBe(200);

    // Refresh token rotation
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: loginBody.data.tokens.refreshToken });
    expect(refreshRes.status).toBe(200);

    // Verify website endpoint returns POSSIBLY_BROKEN on 503
    const verifyRes = await request(app)
      .post('/api/discovery/verify-website')
      .set('Authorization', `Bearer ${loginBody.data.tokens.accessToken}`)
      .send({ url: 'https://broken.example.com' });
    expect(verifyRes.status).toBe(200);
    const verifyBody = verifyRes.body as { data: { websiteStatus: string } };
    expect(verifyBody.data.websiteStatus).toBe('POSSIBLY_BROKEN');
  });

  it('returns paginated deduplicated search results, saves leads idempotently, and enforces quota', async () => {
    const { app } = setupTestApp(2);
    const agent = request.agent(app);

    await agent.post('/api/auth/login').send({
      email: env.WORKSPACE_ADMIN_EMAIL,
      password: env.WORKSPACE_ADMIN_PASSWORD,
    });

    // Invalid radius check
    const badReq = await agent.post('/api/discovery/search').send({
      city: 'Surat',
      category: 'Restaurants',
      radiusKm: 99,
      websiteStatus: 'ALL',
      maxResults: 25,
    });
    expect(badReq.status).toBe(400);

    // Page 1 search (pageSize=2)
    const page1Res = await agent.post('/api/discovery/search').send({
      city: 'Surat',
      category: 'Restaurants',
      radiusKm: 10,
      websiteStatus: 'ALL',
      maxResults: 25,
      page: 1,
      pageSize: 2,
    });
    expect(page1Res.status).toBe(200);
    const page1Body = page1Res.body as {
      success: boolean;
      data: {
        searchId: string;
        items: BusinessDiscoveryItem[];
        totalFound: number;
        hasMore: boolean;
        deduplicatedCount: number;
      };
    };
    expect(page1Body.success).toBe(true);
    expect(page1Body.data.totalFound).toBe(4);
    expect(page1Body.data.deduplicatedCount).toBe(1);
    expect(page1Body.data.items).toHaveLength(2);
    expect(page1Body.data.hasMore).toBe(true);

    // Page 2 from stored snapshot (0 extra API calls)
    const page2Res = await agent.get(
      `/api/discovery/searches/${page1Body.data.searchId}?page=2&pageSize=2`,
    );
    expect(page2Res.status).toBe(200);
    const page2Body = page2Res.body as {
      data: { items: BusinessDiscoveryItem[]; hasMore: boolean; estimatedApiRequests: number };
    };
    expect(page2Body.data.items).toHaveLength(2);
    expect(page2Body.data.hasMore).toBe(false);
    expect(page2Body.data.estimatedApiRequests).toBe(0);

    // Save first lead twice -> 1 saved, 1 duplicate skipped
    const itemToSave = page1Body.data.items[0];
    expect(itemToSave).toBeDefined();
    if (itemToSave) {
      const saveRes = await agent.post('/api/discovery/save-leads').send({
        items: [itemToSave, itemToSave],
      });
      expect(saveRes.status).toBe(201);
      const saveBody = saveRes.body as {
        data: { savedCount: number; skippedDuplicates: number };
      };
      expect(saveBody.data.savedCount).toBe(1);
      expect(saveBody.data.skippedDuplicates).toBe(1);
    }

    // Second search marks saved lead as alreadyInLeads=true
    const secondSearch = await agent.post('/api/discovery/search').send({
      city: 'Surat',
      category: 'Restaurants',
      radiusKm: 10,
      websiteStatus: 'ALL',
      maxResults: 25,
      page: 1,
      pageSize: 10,
    });
    expect(secondSearch.status).toBe(200);
    const secondBody = secondSearch.body as {
      data: { items: BusinessDiscoveryItem[] };
    };
    expect(secondBody.data.items[0]?.alreadyInLeads).toBe(true);

    // Third search hits daily quota limit (limit=2)
    const quotaHit = await agent.post('/api/discovery/search').send({
      city: 'Surat',
      category: 'Restaurants',
      radiusKm: 10,
      websiteStatus: 'ALL',
      maxResults: 25,
    });
    expect(quotaHit.status).toBe(429);

    const recentRes = await agent.get('/api/discovery/recent');
    expect(recentRes.status).toBe(200);
    const quotaRes = await agent.get('/api/discovery/quota');
    expect(quotaRes.status).toBe(200);
  });
});
