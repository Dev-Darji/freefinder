import crypto from 'node:crypto';
import { z } from 'zod';
import { isDatabaseConnected } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { ApiUsageModel } from '../../models/ApiUsage.model.js';
import { normalizePhoneNumber } from '../../utils/normalize.js';

const WhatsAppSendResponseSchema = z.object({
  messages: z.array(z.object({ id: z.string() })).min(1),
});

export interface SendTemplateInput {
  toPhone: string;
  templateName: string;
  languageCode: string;
  bodyParameters: readonly string[];
  idempotencyKey: string;
  userId: string;
  workspaceId: string;
}

export interface SendTextInput {
  toPhone: string;
  text: string;
  lastInboundAt: string | null;
  idempotencyKey: string;
  userId: string;
  workspaceId: string;
}

const STOP_KEYWORDS = new Set([
  'stop',
  'stopall',
  'unsubscribe',
  'cancel',
  'end',
  'quit',
  'optout',
  'opt out',
  'बंद',
  'બંધ',
]);

export function isStopOptOutMessage(text: string): boolean {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[.!?,]+$/g, '')
    .replace(/\s+/g, ' ');
  return STOP_KEYWORDS.has(normalized);
}

export function isWithinCustomerServiceWindow(
  lastInboundAt: string | null,
  now: Date = new Date(),
): boolean {
  if (!lastInboundAt) return false;
  const inboundMs = new Date(lastInboundAt).getTime();
  if (Number.isNaN(inboundMs)) return false;
  const hoursElapsed = (now.getTime() - inboundMs) / (60 * 60 * 1000);
  return hoursElapsed >= 0 && hoursElapsed <= 24;
}

export function verifyWhatsAppSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  appSecret: string = env.WHATSAPP_APP_SECRET,
): boolean {
  if (!appSecret || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const providedHex = signatureHeader.slice('sha256='.length);
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(providedHex, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class WhatsAppCloudService {
  private readonly phoneNumberId: string;
  private readonly accessToken: string;
  private readonly apiVersion: string;
  private readonly fetchImpl: typeof fetch;
  private readonly backoffBaseMs: number;
  private readonly sentIdempotencyCache: Map<string, string> = new Map();

  constructor(options?: {
    phoneNumberId?: string;
    accessToken?: string;
    apiVersion?: string;
    fetchImpl?: typeof fetch;
    backoffBaseMs?: number;
  }) {
    this.phoneNumberId = (options?.phoneNumberId ?? env.WHATSAPP_PHONE_NUMBER_ID).trim();
    this.accessToken = (options?.accessToken ?? env.WHATSAPP_ACCESS_TOKEN).trim();
    this.apiVersion = options?.apiVersion ?? env.WHATSAPP_API_VERSION;
    this.fetchImpl = options?.fetchImpl ?? fetch;
    this.backoffBaseMs = options?.backoffBaseMs ?? 250;
  }

  public isConfigured(): boolean {
    return this.phoneNumberId.length > 0 && this.accessToken.length > 0;
  }

  public async sendTemplateMessage(input: SendTemplateInput): Promise<{ messageId: string }> {
    const existingId = this.sentIdempotencyCache.get(input.idempotencyKey);
    if (existingId) {
      return { messageId: existingId };
    }

    if (!this.isConfigured()) {
      throw new AppError(
        503,
        'WHATSAPP_NOT_CONFIGURED',
        'WhatsApp Cloud API credentials are not configured.',
      );
    }

    const toDigits = normalizePhoneNumber(input.toPhone);
    if (!toDigits) {
      throw new AppError(400, 'INVALID_PHONE', 'Recipient phone number is invalid.');
    }

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      type: 'template',
      template: {
        name: input.templateName,
        language: { code: input.languageCode },
        components:
          input.bodyParameters.length > 0
            ? [
                {
                  type: 'body',
                  parameters: input.bodyParameters.map((text) => ({ type: 'text', text })),
                },
              ]
            : undefined,
      },
    };

    const messageId = await this.dispatchWithRetry(
      payload,
      input.userId,
      input.workspaceId,
      'whatsapp:sendTemplate',
    );
    this.sentIdempotencyCache.set(input.idempotencyKey, messageId);
    return { messageId };
  }

  public async sendFreeformReply(input: SendTextInput): Promise<{ messageId: string }> {
    if (!isWithinCustomerServiceWindow(input.lastInboundAt)) {
      throw new AppError(
        400,
        'OUTSIDE_SERVICE_WINDOW',
        'Free-form WhatsApp text is allowed only within 24 hours of a customer reply. Use an approved template instead.',
      );
    }

    const existingId = this.sentIdempotencyCache.get(input.idempotencyKey);
    if (existingId) {
      return { messageId: existingId };
    }

    if (!this.isConfigured()) {
      throw new AppError(
        503,
        'WHATSAPP_NOT_CONFIGURED',
        'WhatsApp Cloud API credentials are not configured.',
      );
    }

    const toDigits = normalizePhoneNumber(input.toPhone);
    if (!toDigits) {
      throw new AppError(400, 'INVALID_PHONE', 'Recipient phone number is invalid.');
    }

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      type: 'text',
      text: { body: input.text },
    };

    const messageId = await this.dispatchWithRetry(
      payload,
      input.userId,
      input.workspaceId,
      'whatsapp:sendText',
    );
    this.sentIdempotencyCache.set(input.idempotencyKey, messageId);
    return { messageId };
  }

  private async dispatchWithRetry(
    payload: Record<string, unknown>,
    userId: string,
    workspaceId: string,
    operation: string,
  ): Promise<string> {
    const endpoint = `https://graph.facebook.com/${encodeURIComponent(this.apiVersion)}/${encodeURIComponent(this.phoneNumberId)}/messages`;
    const nowIso = new Date().toISOString();
    const dateKey = nowIso.slice(0, 10);
    const monthKey = nowIso.slice(0, 7);

    let lastError: AppError | null = null;
    for (let attempt = 0; attempt <= 2; attempt += 1) {
      if (attempt > 0) {
        await sleep(this.backoffBaseMs * Math.pow(2, attempt - 1));
      }

      try {
        const res = await this.fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.accessToken}`,
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errBody = await res.text();
          if (res.status === 429 || res.status >= 500) {
            lastError = new AppError(
              res.status,
              'WHATSAPP_RETRYABLE_ERROR',
              `WhatsApp API transient HTTP ${res.status}`,
              errBody,
            );
            continue;
          }
          await this.safeLogUsage(
            userId,
            workspaceId,
            operation,
            dateKey,
            monthKey,
            'error',
            `HTTP_${res.status}`,
          );
          throw new AppError(
            502,
            'WHATSAPP_SEND_FAILED',
            `WhatsApp Cloud API returned HTTP ${res.status}`,
            errBody,
          );
        }

        const jsonUnknown: unknown = await res.json();
        const parsed = WhatsAppSendResponseSchema.safeParse(jsonUnknown);
        if (!parsed.success) {
          throw new AppError(
            502,
            'WHATSAPP_INVALID_RESPONSE',
            'WhatsApp API response missing message id.',
          );
        }

        await this.safeLogUsage(userId, workspaceId, operation, dateKey, monthKey, 'success');
        return parsed.data.messages[0]?.id ?? '';
      } catch (err) {
        if (err instanceof AppError && err.code !== 'WHATSAPP_RETRYABLE_ERROR') {
          throw err;
        }
        lastError =
          err instanceof AppError
            ? err
            : new AppError(502, 'WHATSAPP_NETWORK_ERROR', 'WhatsApp network request failed.');
      }
    }

    await this.safeLogUsage(
      userId,
      workspaceId,
      operation,
      dateKey,
      monthKey,
      'error',
      lastError?.code,
    );
    throw lastError ?? new AppError(502, 'WHATSAPP_SEND_FAILED', 'WhatsApp message send failed.');
  }

  private async safeLogUsage(
    userId: string,
    workspaceId: string,
    operation: string,
    dateKey: string,
    monthKey: string,
    status: 'success' | 'error',
    errorCode?: string,
  ): Promise<void> {
    if (!isDatabaseConnected()) return;
    try {
      await ApiUsageModel.create({
        userId,
        workspaceId,
        provider: 'whatsapp',
        operation,
        requestCount: 1,
        dateKey,
        monthKey,
        status,
        errorCode,
      });
    } catch {
      // Usage logging failure must not crash message dispatch in unit tests without DB
    }
  }
}
