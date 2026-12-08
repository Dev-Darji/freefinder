import crypto from 'node:crypto';
import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { isDatabaseConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { CampaignModel } from '../models/Campaign.model.js';
import { ConsentModel } from '../models/Consent.model.js';
import { LeadModel } from '../models/Lead.model.js';
import { WebhookEventModel } from '../models/WebhookEvent.model.js';
import { resolveDefaultWebhookSecrets } from '../services/settings/settings.service.js';
import {
  isStopOptOutMessage,
  verifyWhatsAppSignature,
} from '../services/whatsapp/whatsappCloud.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { normalizePhoneNumber } from '../utils/normalize.js';

const WhatsAppWebhookPayloadSchema = z.object({
  object: z.string(),
  entry: z
    .array(
      z.object({
        id: z.string(),
        changes: z
          .array(
            z.object({
              field: z.string(),
              value: z
                .object({
                  statuses: z
                    .array(
                      z.object({
                        id: z.string(),
                        status: z.enum(['sent', 'delivered', 'read', 'failed']),
                        recipient_id: z.string(),
                        timestamp: z.string().optional(),
                        errors: z
                          .array(
                            z.object({ code: z.number().optional(), title: z.string().optional() }),
                          )
                          .optional(),
                      }),
                    )
                    .optional(),
                  messages: z
                    .array(
                      z.object({
                        id: z.string(),
                        from: z.string(),
                        type: z.string(),
                        timestamp: z.string().optional(),
                        text: z.object({ body: z.string() }).optional(),
                      }),
                    )
                    .optional(),
                })
                .optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
});

export interface WebhookPersistenceAdapter {
  hasProcessedEvent(eventId: string): Promise<boolean>;
  markProcessedEvent(eventId: string, payloadHash: string): Promise<void>;
  applyOptOutByPhone(normalizedPhone: string, reason: string): Promise<void>;
  applyInboundReplyByPhone(normalizedPhone: string, messageBody: string): Promise<void>;
  applyDeliveryStatus(params: {
    normalizedPhone: string;
    status: 'sent' | 'delivered' | 'read' | 'failed';
    errorReason: string | null;
  }): Promise<void>;
}

class MongooseWebhookPersistence implements WebhookPersistenceAdapter {
  public async hasProcessedEvent(eventId: string): Promise<boolean> {
    const existing = await WebhookEventModel.findOne({ eventId }).select({ _id: 1 }).lean();
    return Boolean(existing);
  }

  public async markProcessedEvent(eventId: string, payloadHash: string): Promise<void> {
    await WebhookEventModel.create({
      eventId,
      provider: 'whatsapp',
      payloadHash,
      processedAt: new Date(),
    });
  }

  public async applyOptOutByPhone(normalizedPhone: string, reason: string): Promise<void> {
    const leads = await LeadModel.find({ normalizedPhone });
    const nowIso = new Date().toISOString();

    for (const lead of leads) {
      const prevStatus = lead.leadStatus;
      lead.eligibility = 'OPTED_OUT';
      lead.leadStatus = 'Opted Out';
      lead.consentHistory.push({
        id: `con-${Date.now()}`,
        basis: lead.consentBasis,
        recordedAt: nowIso,
        recordedBy: 'WhatsApp STOP Webhook',
        note: reason,
        action: 'opt_out',
      });
      if (prevStatus !== 'Opted Out') {
        lead.statusHistory.push({
          id: `st-${Date.now()}`,
          fromStatus: prevStatus,
          toStatus: 'Opted Out',
          changedAt: nowIso,
          changedBy: 'WhatsApp STOP Webhook',
          note: reason,
        });
      }
      await lead.save();

      await ConsentModel.create({
        userId: lead.userId,
        workspaceId: lead.workspaceId,
        leadId: String(lead._id),
        normalizedPhone,
        action: 'opt_out',
        basis: lead.consentBasis,
        note: reason,
        recordedBy: 'WhatsApp STOP Webhook',
      });
    }
  }

  public async applyInboundReplyByPhone(
    normalizedPhone: string,
    messageBody: string,
  ): Promise<void> {
    const leads = await LeadModel.find({ normalizedPhone });
    const nowIso = new Date().toISOString();

    for (const lead of leads) {
      lead.messageHistory.push({
        id: `mh-${Date.now()}`,
        campaignId: null,
        campaignName: null,
        body: messageBody,
        language: 'English',
        direction: 'inbound',
        deliveryStatus: 'replied',
        timestamp: nowIso,
      });
      if (lead.leadStatus === 'Contacted') {
        lead.statusHistory.push({
          id: `st-${Date.now()}`,
          fromStatus: 'Contacted',
          toStatus: 'Replied',
          changedAt: nowIso,
          changedBy: 'WhatsApp Webhook',
        });
        lead.leadStatus = 'Replied';
      }
      await lead.save();
    }
  }

  public async applyDeliveryStatus(params: {
    normalizedPhone: string;
    status: 'sent' | 'delivered' | 'read' | 'failed';
    errorReason: string | null;
  }): Promise<void> {
    await CampaignModel.updateMany(
      { 'recipients.phone': { $regex: params.normalizedPhone.slice(-10) } },
      {
        $set: {
          'recipients.$.deliveryStatus': params.status,
          ...(params.errorReason ? { 'recipients.$.errorReason': params.errorReason } : {}),
        },
      },
    );
  }
}

export function createWhatsAppWebhookRouter(
  persistence: WebhookPersistenceAdapter = new MongooseWebhookPersistence(),
  appSecret?: string,
  verifyToken?: string,
): Router {
  const router = Router();
  const hasExplicitSecret = appSecret !== undefined;
  const hasExplicitVerify = verifyToken !== undefined;

  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const mode = req.query['hub.mode'];
      const token = req.query['hub.verify_token'];
      const challenge = req.query['hub.challenge'];

      const effectiveVerifyToken = hasExplicitVerify
        ? verifyToken
        : isDatabaseConnected()
          ? (await resolveDefaultWebhookSecrets()).verifyToken
          : env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

      if (
        mode === 'subscribe' &&
        typeof token === 'string' &&
        effectiveVerifyToken &&
        token === effectiveVerifyToken
      ) {
        res.status(200).send(typeof challenge === 'string' ? challenge : '');
        return;
      }
      next(new AppError(403, 'WEBHOOK_VERIFICATION_FAILED', 'Invalid webhook verify token.'));
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawBodyVal: unknown = Reflect.get(req, 'rawBody');
      const rawBuf = Buffer.isBuffer(rawBodyVal)
        ? rawBodyVal
        : Buffer.from(JSON.stringify(req.body ?? {}));

      const effectiveSecret = hasExplicitSecret
        ? appSecret
        : isDatabaseConnected()
          ? (await resolveDefaultWebhookSecrets()).appSecret
          : env.WHATSAPP_APP_SECRET;

      if (effectiveSecret) {
        const sigHeader = req.headers['x-hub-signature-256'];
        const sig = typeof sigHeader === 'string' ? sigHeader : undefined;
        if (!verifyWhatsAppSignature(rawBuf, sig, effectiveSecret)) {
          throw new AppError(
            401,
            'INVALID_WEBHOOK_SIGNATURE',
            'Invalid WhatsApp webhook signature.',
          );
        }
      }

      const parsed = WhatsAppWebhookPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Malformed WhatsApp webhook payload.');
      }

      let processedCount = 0;
      let duplicateCount = 0;
      const payloadHash = crypto.createHash('sha256').update(rawBuf).digest('hex');

      for (const entry of parsed.data.entry ?? []) {
        for (const change of entry.changes ?? []) {
          const val = change.value;
          if (!val) continue;

          for (const statusItem of val.statuses ?? []) {
            const eventKey = `status:${statusItem.id}:${statusItem.status}`;
            if (await persistence.hasProcessedEvent(eventKey)) {
              duplicateCount += 1;
              continue;
            }
            const normPhone = normalizePhoneNumber(statusItem.recipient_id);
            if (normPhone) {
              const firstErr = statusItem.errors?.[0];
              const errorReason = firstErr
                ? `${firstErr.code ?? 'ERR'}: ${firstErr.title ?? 'Delivery failed'}`
                : null;
              await persistence.applyDeliveryStatus({
                normalizedPhone: normPhone,
                status: statusItem.status,
                errorReason,
              });
            }
            await persistence.markProcessedEvent(eventKey, payloadHash);
            processedCount += 1;
          }

          for (const msgItem of val.messages ?? []) {
            const eventKey = `msg:${msgItem.id}`;
            if (await persistence.hasProcessedEvent(eventKey)) {
              duplicateCount += 1;
              continue;
            }
            const normPhone = normalizePhoneNumber(msgItem.from);
            const bodyText = msgItem.text?.body ?? '';
            if (normPhone && bodyText) {
              if (isStopOptOutMessage(bodyText)) {
                await persistence.applyOptOutByPhone(
                  normPhone,
                  `Inbound WhatsApp STOP keyword: "${bodyText}"`,
                );
              } else {
                await persistence.applyInboundReplyByPhone(normPhone, bodyText);
              }
            }
            await persistence.markProcessedEvent(eventKey, payloadHash);
            processedCount += 1;
          }
        }
      }

      sendSuccess(res, { processedCount, duplicateCount }, 200);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
