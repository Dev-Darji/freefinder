import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AnalyticsOverview,
  AppSettings,
  AuthSessionResponse,
  BusinessDiscoveryItem,
  Campaign,
  DashboardSummary,
  DiscoveryQuota,
  Lead,
  LeadsPaginatedResponse,
  MessageDraft,
  MessageTemplate,
  SavedLeadList,
  StudioDatasetResponse,
} from '@lead-finder/shared';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { ConsentModel } from '../src/models/Consent.model.js';
import { resolveWorkspaceCredentials } from '../src/services/settings/settings.service.js';

function makeDiscoveryItem(index: number, phone: string | null): BusinessDiscoveryItem {
  return {
    id: `gplace-${index}`,
    placeId: `gplace-${index}`,
    name: `Heritage Taste ${index}`,
    category: 'Restaurants',
    address: `${10 + index} Ring Road, Surat, Gujarat`,
    city: 'Surat',
    phone,
    officialWebsite: null,
    mapLink: `https://maps.google.com/?cid=${index}`,
    rating: 4.5,
    reviewCount: 75 + index,
    websiteStatus: 'NO_WEBSITE_DETECTED',
    evidence: {
      checkedUrl: null,
      normalisedDomain: null,
      httpStatus: null,
      reason: 'No official website detected',
      denylistMatched: false,
      checkedAt: new Date().toISOString(),
      sourcesChecked: ['Google Places API'],
    },
    alreadyInLeads: false,
  };
}

describe('End-to-end API + MongoDB integration suite', () => {
  let mongod: MongoMemoryServer | null = null;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  }, 120_000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) {
      await mongod.stop();
    }
  }, 30_000);

  it('runs auth, encrypted API settings, leads, studio approvals, campaigns, webhooks & analytics against real MongoDB', async () => {
    const app = createApp();
    const agent = request.agent(app);

    // 1. Auth login + /me + refresh
    const loginRes = await agent.post('/api/auth/login').send({
      email: env.WORKSPACE_ADMIN_EMAIL,
      password: env.WORKSPACE_ADMIN_PASSWORD,
    });
    expect(loginRes.status).toBe(200);
    const loginBody = loginRes.body as { success: boolean; data: AuthSessionResponse };
    expect(loginBody.success).toBe(true);
    const bearer = loginBody.data.tokens.accessToken;

    const meRes = await agent.get('/api/auth/me').set('Authorization', `Bearer ${bearer}`);
    expect(meRes.status).toBe(200);

    // 2. Settings: save encrypted Gemini, Places & WhatsApp secrets
    const testWebhookSecret = 'whsec_test_integration_secret';
    const settingsPut = await agent
      .put('/api/settings')
      .set('Authorization', `Bearer ${bearer}`)
      .send({
        secrets: {
          geminiApiKey: 'AIzaTestGeminiKeyEnd9876',
          placesApiKey: 'AIzaTestPlacesKeyEnd4321',
          whatsappAccessToken: 'EAA_test_whatsapp_tok_7788',
          whatsappAppSecret: testWebhookSecret,
          whatsappVerifyToken: 'verify_tok_3344',
        },
        whatsappConfig: {
          phoneNumberId: '1099887766',
          businessAccountId: '2099887766',
          webhookUrl: 'https://example.com/api/webhooks/whatsapp',
        },
      });
    expect(settingsPut.status).toBe(200);
    const settingsBody = settingsPut.body as { data: AppSettings };
    const rawSettingsJson = JSON.stringify(settingsBody.data);
    expect(rawSettingsJson).not.toContain('AIzaTestGeminiKeyEnd9876');
    expect(rawSettingsJson).not.toContain('AIzaTestPlacesKeyEnd4321');
    expect(rawSettingsJson).not.toContain('EAA_test_whatsapp_tok_7788');
    expect(
      settingsBody.data.integrations.find((i) => i.provider === 'gemini')?.maskedKeyLast4,
    ).toBe('9876');

    // Decrypted resolver returns workspace secrets cleanly
    const resolved = await resolveWorkspaceCredentials(loginBody.data.user);
    expect(resolved.geminiApiKey).toBe('AIzaTestGeminiKeyEnd9876');
    expect(resolved.placesApiKey).toBe('AIzaTestPlacesKeyEnd4321');
    expect(resolved.whatsappAppSecret).toBe(testWebhookSecret);

    // Quota & Studio reflect UI-configured credentials
    const quotaRes = await agent
      .get('/api/discovery/quota')
      .set('Authorization', `Bearer ${bearer}`);
    expect(quotaRes.status).toBe(200);
    expect((quotaRes.body as { data: DiscoveryQuota }).data.configured).toBe(true);

    // 3. Save leads, manage lists, consent, notes & bulk status update
    const saveRes = await agent
      .post('/api/discovery/save-leads')
      .set('Authorization', `Bearer ${bearer}`)
      .send({
        items: [makeDiscoveryItem(1, '+91 98250 11111'), makeDiscoveryItem(2, null)],
      });
    expect(saveRes.status).toBe(201);
    expect((saveRes.body as { data: { savedCount: number } }).data.savedCount).toBe(2);

    const leadsRes = await agent.get('/api/leads').set('Authorization', `Bearer ${bearer}`);
    expect(leadsRes.status).toBe(200);
    const leads = (leadsRes.body as { data: LeadsPaginatedResponse }).data.items;
    expect(leads).toHaveLength(2);

    const leadWithPhone = leads.find((l) => l.phone !== null) as Lead;
    const leadWithoutPhone = leads.find((l) => l.phone === null) as Lead;
    expect(leadWithPhone).toBeDefined();
    expect(leadWithoutPhone).toBeDefined();

    // Saved list & bulk assign
    const listRes = await agent
      .post('/api/leads/lists')
      .set('Authorization', `Bearer ${bearer}`)
      .send({ name: 'Surat VIP', description: 'Priority targets' });
    expect(listRes.status).toBe(201);
    const listId = (listRes.body as { data: SavedLeadList }).data.id;

    const bulkListRes = await agent
      .post('/api/leads/bulk/list')
      .set('Authorization', `Bearer ${bearer}`)
      .send({ leadIds: [leadWithPhone.id], listId });
    expect(bulkListRes.status).toBe(200);

    // Record consent + verify eligibility becomes ELIGIBLE
    const consentRes = await agent
      .post(`/api/leads/${leadWithPhone.id}/consent`)
      .set('Authorization', `Bearer ${bearer}`)
      .send({ basis: 'inbound_enquiry', note: 'Called asking for menu site demo' });
    expect(consentRes.status).toBe(200);
    expect((consentRes.body as { data: Lead }).data.eligibility).toBe('ELIGIBLE');

    // Bulk status Verified -> Selected
    const bulkStatusRes = await agent
      .post('/api/leads/bulk/status')
      .set('Authorization', `Bearer ${bearer}`)
      .send({ leadIds: [leadWithPhone.id, leadWithoutPhone.id], leadStatus: 'Selected' });
    expect(bulkStatusRes.status).toBe(200);
    expect((bulkStatusRes.body as { data: { updatedCount: number } }).data.updatedCount).toBe(2);

    // 4. Message Studio: check aiConfigured=true, generate fallback draft, approve & lock
    const studioDatasetRes = await agent
      .get('/api/studio/dataset')
      .set('Authorization', `Bearer ${bearer}`);
    expect(studioDatasetRes.status).toBe(200);
    expect((studioDatasetRes.body as { data: StudioDatasetResponse }).data.aiConfigured).toBe(true);

    const tplRes = await agent
      .post('/api/studio/templates')
      .set('Authorization', `Bearer ${bearer}`)
      .send({
        name: 'Restaurant Gujarati Intro',
        category: 'Restaurants',
        language: 'Gujarati',
        tone: 'Friendly',
        body: 'નમસ્તે {{business_name}}! {{city}} માટે {{features}} વેબસાઇટ. બંધ કરવા STOP લખો.',
        isDefault: true,
      });
    expect(tplRes.status).toBe(201);
    const tplId = (tplRes.body as { data: MessageTemplate }).data.id;

    const genRes = await agent
      .post('/api/studio/generate')
      .set('Authorization', `Bearer ${bearer}`)
      .send({
        leadId: leadWithPhone.id,
        language: 'Gujarati',
        tone: 'Friendly',
        forceTemplate: true,
      });
    expect(genRes.status).toBe(200);
    const draft = (genRes.body as { data: MessageDraft }).data;
    expect(draft.body).toContain(leadWithPhone.name);
    expect(draft.approvalStatus).toBe('awaiting_approval');

    const approveRes = await agent
      .post(`/api/studio/drafts/${draft.id}/approve`)
      .set('Authorization', `Bearer ${bearer}`);
    expect(approveRes.status).toBe(200);
    expect((approveRes.body as { data: MessageDraft }).data.approvalStatus).toBe('approved');

    // Locked draft rejects edit
    const blockedEditRes = await agent
      .patch(`/api/studio/drafts/${draft.id}`)
      .set('Authorization', `Bearer ${bearer}`)
      .send({ body: 'Should fail while locked' });
    expect(blockedEditRes.status).toBe(400);

    await agent.delete(`/api/studio/templates/${tplId}`).set('Authorization', `Bearer ${bearer}`);

    // 5. Campaign creation (1 eligible + 1 NO_PHONE excluded) + pause/resume
    const cmpRes = await agent
      .post('/api/campaigns')
      .set('Authorization', `Bearer ${bearer}`)
      .send({
        name: 'Surat Food Launch',
        description: 'Initial outreach',
        sourceListId: null,
        selectedLeadIds: [leadWithPhone.id, leadWithoutPhone.id],
        sendMode: 'now',
        scheduledFor: null,
        dailyLimit: 25,
        sendingWindowStart: '09:00',
        sendingWindowEnd: '20:00',
        timezone: 'Asia/Kolkata',
        confirmConsent: true,
      });
    expect(cmpRes.status).toBe(201);
    const campaign = (cmpRes.body as { data: Campaign }).data;
    expect(campaign.counts.eligible).toBe(1);
    expect(campaign.counts.ineligible).toBe(1);
    expect(campaign.counts.scheduled).toBe(1);

    const pauseRes = await agent
      .post(`/api/campaigns/${campaign.id}/pause`)
      .set('Authorization', `Bearer ${bearer}`);
    expect(pauseRes.status).toBe(200);
    expect((pauseRes.body as { data: Campaign }).data.status).toBe('Paused');

    // 6. Dashboard & Analytics real MongoDB aggregations
    const dashRes = await agent
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${bearer}`);
    expect(dashRes.status).toBe(200);
    const dash = (dashRes.body as { data: DashboardSummary }).data;
    expect(dash.stats.discovered).toBe(2);
    expect(dash.stats.withoutWebsites).toBe(2);
    expect(dash.stats.messagesGenerated).toBe(1);

    const analyticsRes = await agent
      .get('/api/analytics/overview?range=30d')
      .set('Authorization', `Bearer ${bearer}`);
    expect(analyticsRes.status).toBe(200);
    const analytics = (analyticsRes.body as { data: AnalyticsOverview }).data;
    expect(analytics.byCity.some((c) => c.city === 'Surat')).toBe(true);

    // 7. Signed WhatsApp webhook STOP opt-out flips Lead in MongoDB
    const webhookPayload = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba-1',
          changes: [
            {
              field: 'messages',
              value: {
                messages: [
                  {
                    id: 'wamid-stop-1',
                    from: '919825011111',
                    type: 'text',
                    text: { body: 'STOP' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const hmacSig = `sha256=${crypto
      .createHmac('sha256', testWebhookSecret)
      .update(Buffer.from(webhookPayload))
      .digest('hex')}`;

    const webhookRes = await agent
      .post('/api/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', hmacSig)
      .send(webhookPayload);
    expect(webhookRes.status).toBe(200);
    expect((webhookRes.body as { data: { processedCount: number } }).data.processedCount).toBe(1);

    const optedOutLeadRes = await agent
      .get(`/api/leads/${leadWithPhone.id}/export`)
      .set('Authorization', `Bearer ${bearer}`);
    expect(optedOutLeadRes.status).toBe(200);
    const optedOutLead = (optedOutLeadRes.body as { data: Lead }).data;
    expect(optedOutLead.leadStatus).toBe('Opted Out');
    expect(optedOutLead.eligibility).toBe('OPTED_OUT');
  });

  it('serves lead facets, select-all IDs and server pagination, and records bulk opt-outs in the consent ledger', async () => {
    const app = createApp();
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: env.WORKSPACE_ADMIN_EMAIL,
      password: env.WORKSPACE_ADMIN_PASSWORD,
    });
    const bearer = (loginRes.body as { data: AuthSessionResponse }).data.tokens.accessToken;
    const auth = { Authorization: `Bearer ${bearer}` };

    const items = [201, 202, 203].map((i) => ({
      ...makeDiscoveryItem(i, `+91 98250 2${i}00`),
      city: 'Ahmedabad',
    }));
    const saveRes = await agent.post('/api/discovery/save-leads').set(auth).send({ items });
    expect(saveRes.status).toBe(201);

    // Facets list every city in the workspace, independent of pagination.
    const facetsRes = await agent.get('/api/leads/facets').set(auth);
    expect(facetsRes.status).toBe(200);
    const facets = (facetsRes.body as { data: { cities: string[]; categories: string[] } }).data;
    expect(facets.cities).toContain('Ahmedabad');
    expect(facets.categories).toContain('Restaurants');

    // Server-side pagination returns distinct pages.
    const page1 = await agent.get('/api/leads?city=Ahmedabad&page=1&pageSize=2').set(auth);
    const page2 = await agent.get('/api/leads?city=Ahmedabad&page=2&pageSize=2').set(auth);
    const p1 = (page1.body as { data: LeadsPaginatedResponse }).data;
    const p2 = (page2.body as { data: LeadsPaginatedResponse }).data;
    expect(p1.total).toBe(3);
    expect(p1.items).toHaveLength(2);
    expect(p2.items).toHaveLength(1);
    expect(p1.items.map((l) => l.id)).not.toContain(p2.items[0]?.id);

    // "Select all matching" returns every matching ID, not just one page.
    const idsRes = await agent.get('/api/leads/ids?city=Ahmedabad').set(auth);
    expect(idsRes.status).toBe(200);
    const idsData = (idsRes.body as { data: { ids: string[]; total: number; truncated: boolean } })
      .data;
    expect(idsData.ids).toHaveLength(3);
    expect(idsData.total).toBe(3);
    expect(idsData.truncated).toBe(false);

    // Bulk opt-out must write the consent ledger, same as a single opt-out.
    const ledgerBefore = await ConsentModel.countDocuments({ action: 'opt_out' });
    const bulkRes = await agent
      .post('/api/leads/bulk/status')
      .set(auth)
      .send({ leadIds: idsData.ids, leadStatus: 'Opted Out' });
    expect(bulkRes.status).toBe(200);
    expect((bulkRes.body as { data: { updatedCount: number } }).data.updatedCount).toBe(3);
    const ledgerAfter = await ConsentModel.countDocuments({ action: 'opt_out' });
    expect(ledgerAfter - ledgerBefore).toBe(3);

    const optedOut = await agent.get('/api/leads?city=Ahmedabad&eligibility=OPTED_OUT').set(auth);
    expect((optedOut.body as { data: LeadsPaginatedResponse }).data.total).toBe(3);
  });
});
