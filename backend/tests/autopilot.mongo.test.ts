import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AiQuota,
  AuthSessionResponse,
  AutopilotRequest,
  AutopilotResponse,
  BusinessDiscoveryItem,
  DiscoverySearchResponse,
  LeadFacets,
  LeadsPaginatedResponse,
  StudioDatasetResponse,
  UpdateCommonMessageResponse,
} from '@lead-finder/shared';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { AutopilotProgressModel } from '../src/models/Autopilot.model.js';
import { LeadModel } from '../src/models/Lead.model.js';
import type { BusinessDiscoveryProvider } from '../src/services/business/businessProvider.interface.js';
import { DiscoveryService } from '../src/services/business/discovery.service.js';
import type { AiMessageProvider } from '../src/services/ai/aiProvider.interface.js';
import { AutopilotService } from '../src/services/autopilot/autopilot.service.js';
import { StudioService } from '../src/services/studio/studio.service.js';

function item(
  id: string,
  phone: string | null,
  websiteStatus: BusinessDiscoveryItem['websiteStatus'] = 'NO_WEBSITE_DETECTED',
): BusinessDiscoveryItem {
  return {
    id,
    placeId: id,
    name: `Shop ${id}`,
    category: 'Cafes',
    address: 'Ring Road, Surat',
    city: 'Surat',
    phone,
    officialWebsite: null,
    mapLink: 'https://maps.google.com/?cid=1',
    rating: null,
    reviewCount: null,
    websiteStatus,
    evidence: {
      checkedUrl: null,
      normalisedDomain: null,
      httpStatus: null,
      reason: 'test',
      denylistMatched: false,
      checkedAt: new Date().toISOString(),
      sourcesChecked: [],
    },
    alreadyInLeads: false,
  };
}

const provider: BusinessDiscoveryProvider = {
  providerName: 'openstreetmap',
  isConfigured: () => true,
  searchBusinesses: () =>
    Promise.resolve({
      items: [
        item('landline', '0261 4004321'),
        item('a', '98250 00001'),
        item('b', '98250 00002'),
        item('c', '98250 00003'),
        // Same number as "a" under another name: must never get a second message.
        item('a2', '+91 98250 00001'),
        item('nophone', null),
        item('hassite', '98250 00009', 'WEBSITE_AVAILABLE'),
      ],
      nextPageToken: null,
      apiCallsMade: 1,
    }),
};

const noAi: AiMessageProvider = {
  providerName: 'none',
  isConfigured: () => false,
  generateMessage: () => Promise.reject(new Error('not configured')),
};

describe('Autopilot', () => {
  let mongod: MongoMemoryServer | null = null;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  }, 120_000);

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  }, 30_000);

  it('prepares each new business once, shares one message, and never re-queues contacted ones', async () => {
    const app = createApp({
      discoveryService: new DiscoveryService(provider),
      studioService: new StudioService(noAi),
    });
    const login = await request(app).post('/api/auth/login').send({
      email: env.WORKSPACE_ADMIN_EMAIL,
      password: env.WORKSPACE_ADMIN_PASSWORD,
    });
    const token = (login.body as { data: AuthSessionResponse }).data.tokens.accessToken;
    const auth = { Authorization: `Bearer ${token}` };
    const run = async (body: object) => {
      const res = await request(app).post('/api/autopilot/run').set(auth).send(body);
      expect(res.status).toBe(200);
      return (res.body as { data: AutopilotResponse }).data;
    };
    const dataset = async () => {
      const res = await request(app).get('/api/studio/dataset').set(auth);
      return (res.body as { data: StudioDatasetResponse }).data;
    };

    expect((await request(app).post('/api/autopilot/run').set(auth).send({})).status).toBe(400);

    // Only the location is given.
    const first = await run({ city: 'Surat', target: 2 });
    expect(first).toMatchObject({ noPhone: 1, leadsSaved: 2, messagesReady: 2 });

    // The next run moves on: "c" is new, "a2" repeats a number that is already queued.
    const second = await run({ city: 'Surat' });
    expect(second).toMatchObject({ alreadyInLeads: 3, leadsSaved: 2, messagesReady: 2 });
    // Surat is searched to the end, then other cities follow.
    expect(second.locations.slice(0, 2)).toEqual(['Surat', 'Ahmedabad']);

    let data = await dataset();
    expect(data.drafts.map((d) => d.businessName).sort()).toEqual([
      'Shop a',
      'Shop b',
      'Shop c',
      'Shop landline',
    ]);
    expect(data.templates).toHaveLength(0);
    expect(data.drafts.every((d) => d.usesCommonMessage && d.body.includes(d.businessName))).toBe(
      true,
    );
    const byName = (name: string) => {
      const draft = data.drafts.find((d) => d.businessName === name);
      if (!draft) throw new Error(`No draft for ${name}`);
      return draft;
    };

    // "a" is sent and "b" gets its own text; a new common message may only reach the rest.
    const sent = byName('Shop a');
    const sentRes = await request(app)
      .post(`/api/studio/drafts/${sent.id}/mark-sent`)
      .set(auth)
      .send({ body: sent.body });
    expect(sentRes.status).toBe(200);
    await request(app)
      .patch(`/api/studio/drafts/${byName('Shop b').id}`)
      .set(auth)
      .send({ body: 'My own text for b' });

    const commonRes = await request(app)
      .post('/api/studio/common-message')
      .set(auth)
      .send({ body: 'Namaste {{business_name}}', language: 'English', tone: 'Friendly' });
    expect((commonRes.body as { data: UpdateCommonMessageResponse }).data.updatedDrafts).toBe(2);

    data = await dataset();
    expect(byName('Shop a')).toMatchObject({ body: sent.body, leadStatus: 'Contacted' });
    expect(byName('Shop b')).toMatchObject({ body: 'My own text for b', usesCommonMessage: false });
    expect(byName('Shop c').body).toBe('Namaste Shop c');

    // Regenerating without a body writes a different message.
    const regen = await request(app)
      .post('/api/studio/common-message')
      .set(auth)
      .send({ language: 'English', tone: 'Friendly' });
    const regenerated = (regen.body as { data: UpdateCommonMessageResponse }).data;
    expect(regenerated.commonMessage.body).toContain('{{business_name}}');
    expect(regenerated.commonMessage.body).not.toBe('Namaste {{business_name}}');

    const quotaRes = await request(app).get('/api/studio/quota').set(auth);
    expect(quotaRes.status).toBe(200);
    expect((quotaRes.body as { data: AiQuota }).data).toEqual({
      usedToday: 0,
      dailyLimit: env.GEMINI_DAILY_QUOTA_LIMIT,
      configured: false,
    });

    // Nothing new left, and nobody is queued twice.
    const third = await run({ city: 'surat ', otherCities: false });
    expect(third).toMatchObject({ found: 0, leadsSaved: 0, messagesReady: 0, exhausted: true });

    // The location filter offers what was searched ("surat " and "Surat" are one), nothing else.
    const facets = await request(app).get('/api/leads/facets').set(auth);
    expect((facets.body as { data: LeadFacets }).data.cities).toEqual(['Surat']);
    // Leads from before the searched location was kept use their address city.
    const old = byName('Shop c').leadId;
    await LeadModel.updateOne(
      { _id: old },
      { $set: { city: 'Navsari' }, $unset: { searchedIn: 1 } },
    );
    await LeadModel.updateOne({ _id: byName('Shop b').leadId }, { $set: { city: 'Olpad' } });

    // Leads can be filtered by the day they were found.
    const total = async (query: string) => {
      const res = await request(app).get(`/api/leads?${query}`).set(auth);
      expect(res.status).toBe(200);
      return (res.body as { data: LeadsPaginatedResponse }).data.total;
    };
    expect(await total('city=Surat&search=shop')).toBe(3);
    expect(await total('city=Navsari')).toBe(1);
    expect(await total('city=Olpad')).toBe(0);
    data = await dataset();
    expect(byName('Shop b').location).toBe('Surat');
    expect(byName('Shop c').location).toBe('Navsari');
    const midnight = new Date(new Date().toISOString().slice(0, 10)).toISOString();
    expect(await total(`createdFrom=${midnight}`)).toBe(4);
    expect(await total(`createdTo=${midnight}`)).toBe(0);
    expect((await dataset()).drafts).toHaveLength(4);
  }, 60_000);

  it('never brings back a business that was deleted or rejected', async () => {
    const discoveryService = new DiscoveryService(provider);
    const app = createApp({ discoveryService, studioService: new StudioService(noAi) });
    const login = await request(app).post('/api/auth/login').send({
      email: env.WORKSPACE_ADMIN_EMAIL,
      password: env.WORKSPACE_ADMIN_PASSWORD,
    });
    const token = (login.body as { data: AuthSessionResponse }).data.tokens.accessToken;
    const post = async <T>(path: string, body: object): Promise<T> => {
      const res = await request(app)
        .post(path)
        .set({ Authorization: `Bearer ${token}` })
        .send(body);
      expect(res.status, path).toBeLessThan(300);
      return (res.body as { data: T }).data;
    };
    const get = async <T>(path: string): Promise<T> => {
      const res = await request(app)
        .get(path)
        .set({ Authorization: `Bearer ${token}` });
      return (res.body as { data: T }).data;
    };
    await mongoose.connection.dropDatabase();
    const search = async () =>
      await post<DiscoverySearchResponse>('/api/discovery/search', {
        city: 'Surat',
        category: 'Cafes',
        radiusKm: 10,
        websiteStatus: 'ALL',
        maxResults: 50,
        page: 1,
        pageSize: 2,
      });

    const before = await search();
    await post('/api/discovery/reject', { items: [item('a', '98250 00001')] });
    // "a" was on the first page; the second page must still start at the third business.
    const page2 = await get<DiscoverySearchResponse>(
      `/api/discovery/searches/${before.searchId}?page=2&pageSize=2`,
    );
    expect(page2.items.map((i) => i.placeId)).toEqual(['b', 'c']);
    expect((await search()).totalFound).toBe(before.totalFound - 1);

    // "a2" has the rejected number under another name, so it is skipped too.
    const run = { city: 'Surat', otherCities: false, category: 'Cafes' };
    expect(await post('/api/autopilot/run', run)).toMatchObject({ leadsSaved: 3 });

    const { items: leads } = await get<LeadsPaginatedResponse>('/api/leads');
    const removed = leads.filter((l) => l.placeId !== 'c').map((l) => l.id);
    expect(await post('/api/leads/bulk/delete', { leadIds: removed })).toEqual({ deletedCount: 2 });
    const { drafts } = await get<StudioDatasetResponse>('/api/studio/dataset');
    expect(drafts.map((d) => d.businessName)).toEqual(['Shop c']);
    await AutopilotProgressModel.deleteMany({});
    expect(await post('/api/autopilot/run', run)).toMatchObject({ leadsSaved: 0 });

    await post('/api/discovery/reject/undo', { placeIds: ['a'] });
    await AutopilotProgressModel.deleteMany({});
    expect(await post('/api/autopilot/run', run)).toMatchObject({ leadsSaved: 1 });
  }, 60_000);

  it('runs the daily plan once a day in India time and retries a failed run', async () => {
    const auth = {
      userId: 'plan-user',
      workspaceId: 'plan-ws',
      email: 'a@example.com',
      name: 'A',
      role: 'owner' as const,
    };
    const service = new AutopilotService(new DiscoveryService(provider), new StudioService(noAi));
    const settings: AutopilotRequest = {
      city: 'Pune',
      category: 'Cafes',
      target: 1,
      language: 'English',
      tone: 'Friendly',
      otherCities: false,
    };
    // 05:00 UTC is 10:30 in India: 9:00 has passed, so the first run is tomorrow.
    await service.savePlan(
      auth,
      { ...settings, enabled: true, hour: 9 },
      new Date('2026-01-01T05:00:00Z'),
    );
    expect(await service.runDuePlans(new Date('2026-01-01T06:00:00Z'))).toBe(0);
    expect(await service.runDuePlans(new Date('2026-01-02T03:00:00Z'))).toBe(0); // 8:30
    const due = new Date('2026-01-02T03:35:00Z'); // 9:05
    // Two servers checking at the same moment still make one run.
    const twice = await Promise.all([service.runDuePlans(due), service.runDuePlans(due)]);
    expect(twice[0] + twice[1]).toBe(1);
    expect((await service.getPlan(auth)).plan).toMatchObject({ lastMessagesReady: 1 });

    const failing = new AutopilotService(
      new DiscoveryService({
        ...provider,
        searchBusinesses: () => Promise.reject(new Error('map service down')),
      }),
      new StudioService(noAi),
    );
    expect(await failing.runDuePlans(new Date('2026-01-03T04:00:00Z'))).toBe(0);
    expect((await service.getPlan(auth)).plan?.lastError).toBe('map service down');
    expect(await service.runDuePlans(new Date('2026-01-03T04:05:00Z'))).toBe(1);
    expect((await service.getPlan(auth)).plan?.lastError).toBeNull();
  }, 60_000);
});
