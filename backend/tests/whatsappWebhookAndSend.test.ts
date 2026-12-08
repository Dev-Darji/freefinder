import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import {
  WhatsAppCloudService,
  isStopOptOutMessage,
  isWithinCustomerServiceWindow,
  verifyWhatsAppSignature,
} from '../src/services/whatsapp/whatsappCloud.service.js';
import type { WebhookPersistenceAdapter } from '../src/webhooks/whatsapp.webhook.js';
import { createWhatsAppWebhookRouter } from '../src/webhooks/whatsapp.webhook.js';
import express from 'express';
import { errorHandler } from '../src/middleware/errorHandler.js';

describe('WhatsApp Cloud API & Webhook processing', () => {
  it('verifies HMAC-SHA256 webhook signatures and detects STOP opt-outs', () => {
    const secret = 'test-whatsapp-app-secret';
    const raw = Buffer.from('{"object":"whatsapp_business_account","entry":[]}');
    const sig = `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;

    expect(verifyWhatsAppSignature(raw, sig, secret)).toBe(true);
    expect(verifyWhatsAppSignature(raw, 'sha256=deadbeef', secret)).toBe(false);

    expect(isStopOptOutMessage('STOP')).toBe(true);
    expect(isStopOptOutMessage('opt out.')).toBe(true);
    expect(isStopOptOutMessage('बंद')).toBe(true);
    expect(isStopOptOutMessage('Yes please share demo')).toBe(false);
  });

  it('enforces 24h customer-service window and per-(campaign, lead) send idempotency', async () => {
    expect(
      isWithinCustomerServiceWindow('2026-12-08T10:00:00Z', new Date('2026-12-08T20:00:00Z')),
    ).toBe(true);
    expect(
      isWithinCustomerServiceWindow('2026-12-06T10:00:00Z', new Date('2026-12-08T20:00:00Z')),
    ).toBe(false);

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ messages: [{ id: 'wamid.12345' }] }), { status: 200 }),
      );

    const service = new WhatsAppCloudService({
      phoneNumberId: '1049283746',
      accessToken: 'test-token',
      fetchImpl: fetchMock,
      backoffBaseMs: 1,
    });

    const first = await service.sendTemplateMessage({
      toPhone: '+91 98250 11223',
      templateName: 'local_biz_intro_en_v1',
      languageCode: 'en',
      bodyParameters: ['Royal Spice', 'Surat'],
      idempotencyKey: 'cmp-1:lead-1',
      userId: 'u-1',
      workspaceId: 'w-1',
    });
    const duplicate = await service.sendTemplateMessage({
      toPhone: '+91 98250 11223',
      templateName: 'local_biz_intro_en_v1',
      languageCode: 'en',
      bodyParameters: ['Royal Spice', 'Surat'],
      idempotencyKey: 'cmp-1:lead-1',
      userId: 'u-1',
      workspaceId: 'w-1',
    });

    expect(first.messageId).toBe('wamid.12345');
    expect(duplicate.messageId).toBe('wamid.12345');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(
      service.sendFreeformReply({
        toPhone: '+91 98250 11223',
        text: 'Hello',
        lastInboundAt: null,
        idempotencyKey: 'freeform-1',
        userId: 'u-1',
        workspaceId: 'w-1',
      }),
    ).rejects.toThrowError();
  });

  it('processes signed webhook deliveries & STOP opt-outs idempotently', async () => {
    const processed = new Set<string>();
    const optOuts: string[] = [];
    const statuses: string[] = [];

    const persistence: WebhookPersistenceAdapter = {
      hasProcessedEvent: (id) => Promise.resolve(processed.has(id)),
      markProcessedEvent: (id) => {
        processed.add(id);
        return Promise.resolve();
      },
      applyOptOutByPhone: (phone) => {
        optOuts.push(phone);
        return Promise.resolve();
      },
      applyInboundReplyByPhone: () => Promise.resolve(),
      applyDeliveryStatus: (params) => {
        statuses.push(`${params.normalizedPhone}:${params.status}`);
        return Promise.resolve();
      },
    };

    const app = express();
    const secret = 'test-secret-key';
    const verifyToken = 'test-verify-token';
    app.use(
      express.json({
        verify: (req, _res, buf) => {
          Reflect.set(req, 'rawBody', buf);
        },
      }),
    );
    app.use(
      '/api/webhooks/whatsapp',
      createWhatsAppWebhookRouter(persistence, secret, verifyToken),
    );
    app.use(errorHandler);

    // Challenge check
    const challengeOk = await request(app).get(
      '/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=98765',
    );
    expect(challengeOk.status).toBe(200);
    expect(challengeOk.text).toBe('98765');

    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'entry-1',
          changes: [
            {
              field: 'messages',
              value: {
                statuses: [
                  {
                    id: 'wamid.1',
                    status: 'delivered',
                    recipient_id: '919825011223',
                  },
                ],
                messages: [
                  {
                    id: 'wamid.inbound.1',
                    from: '919825011223',
                    type: 'text',
                    text: { body: 'STOP' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const rawBody = JSON.stringify(payload);
    const sig = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;

    const badSigRes = await request(app)
      .post('/api/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', 'sha256=invalid')
      .send(rawBody);
    expect(badSigRes.status).toBe(401);

    const firstPost = await request(app)
      .post('/api/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', sig)
      .send(rawBody);
    expect(firstPost.status).toBe(200);
    expect((firstPost.body as { data: { processedCount: number } }).data.processedCount).toBe(2);
    expect(optOuts).toEqual(['919825011223']);
    expect(statuses).toEqual(['919825011223:delivered']);

    // Re-delivery of same webhook event is ignored idempotently
    const secondPost = await request(app)
      .post('/api/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', sig)
      .send(rawBody);
    expect(secondPost.status).toBe(200);
    expect((secondPost.body as { data: { duplicateCount: number } }).data.duplicateCount).toBe(2);
    expect(optOuts).toHaveLength(1);
    expect(createApp).toBeDefined();
  });
});
