import type {
  AppSettings,
  AuthUser,
  IntegrationConnectionStatus,
  UpdateSettingsRequest,
} from '@lead-finder/shared';
import { isDatabaseConnected } from '../../config/db.js';
import { env } from '../../config/env.js';
import { ApiUsageModel } from '../../models/ApiUsage.model.js';
import { AuditLogModel } from '../../models/AuditLog.model.js';
import {
  WorkspaceSettingsModel,
  type WorkspaceSettingsDocumentAttrs,
} from '../../models/WorkspaceSettings.model.js';
import { decryptSecret, encryptSecret, maskSecretLast4 } from '../../utils/crypto.js';

export interface ResolvedWorkspaceCredentials {
  geminiApiKey: string;
  geminiModel: string;
  placesApiKey: string;
  whatsappAccessToken: string;
  whatsappPhoneNumberId: string;
  whatsappBusinessAccountId: string;
  whatsappAppSecret: string;
  whatsappVerifyToken: string;
}

function safeDecrypt(ciphertext: string | null | undefined): string {
  if (!ciphertext) return '';
  try {
    return decryptSecret(ciphertext).trim();
  } catch {
    return '';
  }
}

export async function resolveDefaultWebhookSecrets(): Promise<{
  appSecret: string;
  verifyToken: string;
}> {
  const doc = isDatabaseConnected()
    ? await WorkspaceSettingsModel.findOne().sort({ updatedAt: -1 }).lean()
    : null;
  return {
    appSecret:
      safeDecrypt(doc?.encryptedSecrets.whatsappAppSecretEnc) || env.WHATSAPP_APP_SECRET.trim(),
    verifyToken:
      safeDecrypt(doc?.encryptedSecrets.whatsappVerifyTokenEnc) ||
      env.WHATSAPP_WEBHOOK_VERIFY_TOKEN.trim(),
  };
}

export async function resolveWorkspaceCredentials(
  auth: AuthUser,
): Promise<ResolvedWorkspaceCredentials> {
  const docs = isDatabaseConnected()
    ? await WorkspaceSettingsModel.findOne({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
      }).lean()
    : null;
  const doc = docs;

  return {
    geminiApiKey: safeDecrypt(doc?.encryptedSecrets.geminiApiKeyEnc) || env.GEMINI_API_KEY.trim(),
    geminiModel: env.GEMINI_MODEL,
    placesApiKey:
      safeDecrypt(doc?.encryptedSecrets.placesApiKeyEnc) || env.GOOGLE_PLACES_API_KEY.trim(),
    whatsappAccessToken:
      safeDecrypt(doc?.encryptedSecrets.whatsappAccessTokenEnc) || env.WHATSAPP_ACCESS_TOKEN.trim(),
    whatsappPhoneNumberId:
      doc?.whatsappConfig.phoneNumberId.trim() || env.WHATSAPP_PHONE_NUMBER_ID.trim(),
    whatsappBusinessAccountId:
      doc?.whatsappConfig.businessAccountId.trim() || env.WHATSAPP_BUSINESS_ACCOUNT_ID.trim(),
    whatsappAppSecret:
      safeDecrypt(doc?.encryptedSecrets.whatsappAppSecretEnc) || env.WHATSAPP_APP_SECRET.trim(),
    whatsappVerifyToken:
      safeDecrypt(doc?.encryptedSecrets.whatsappVerifyTokenEnc) ||
      env.WHATSAPP_WEBHOOK_VERIFY_TOKEN.trim(),
  };
}

export function buildMaskedAppSettings(params: {
  doc: WorkspaceSettingsDocumentAttrs | null;
  monthUsageMap: Map<string, number>;
}): AppSettings {
  const doc = params.doc;

  const geminiLast4 = doc?.encryptedSecrets.geminiKeyLast4 ?? maskSecretLast4(env.GEMINI_API_KEY);
  const placesLast4 =
    doc?.encryptedSecrets.placesKeyLast4 ?? maskSecretLast4(env.GOOGLE_PLACES_API_KEY);
  const waTokenLast4 =
    doc?.encryptedSecrets.whatsappTokenLast4 ?? maskSecretLast4(env.WHATSAPP_ACCESS_TOKEN);
  const waVerifyLast4 =
    doc?.encryptedSecrets.whatsappVerifyLast4 ?? maskSecretLast4(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN);

  const phoneNumberId = doc?.whatsappConfig.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID;
  const businessAccountId =
    doc?.whatsappConfig.businessAccountId || env.WHATSAPP_BUSINESS_ACCOUNT_ID;

  const waConnected = Boolean(waTokenLast4 && phoneNumberId && businessAccountId);

  return {
    integrations: [
      {
        provider: 'gemini',
        label: 'Google Gemini API',
        description:
          'Generates short, structured website proposals in English, Hindi, or Gujarati.',
        status: geminiLast4 ? 'connected' : 'not_connected',
        maskedKeyLast4: geminiLast4,
        quotaUsed: params.monthUsageMap.get('gemini') ?? 0,
        quotaLimit: env.GEMINI_DAILY_QUOTA_LIMIT * 30,
        lastTestedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
        errorMessage: geminiLast4 ? null : 'Add GEMINI_API_KEY in .env or enter below.',
      },
      {
        provider: 'places',
        label: 'Google Places API',
        description: 'Discovers local businesses by city, category, and radius with place IDs.',
        status: placesLast4 ? 'connected' : 'not_connected',
        maskedKeyLast4: placesLast4,
        quotaUsed: params.monthUsageMap.get('places') ?? 0,
        quotaLimit: env.PLACES_DAILY_QUOTA_LIMIT * 30,
        lastTestedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
        errorMessage: placesLast4 ? null : 'Add GOOGLE_PLACES_API_KEY in .env or enter below.',
      },
      {
        provider: 'whatsapp',
        label: 'WhatsApp Cloud API (Official)',
        description: 'Sends approved template messages and processes delivery & STOP webhooks.',
        status: waConnected ? 'connected' : 'not_connected',
        maskedKeyLast4: waTokenLast4,
        quotaUsed: params.monthUsageMap.get('whatsapp') ?? 0,
        quotaLimit: 1000,
        lastTestedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
        errorMessage: waConnected ? null : 'Complete Phone Number ID, Business ID, and Token.',
      },
    ],
    whatsappChecklist: {
      businessAccountConnected: Boolean(businessAccountId),
      phoneNumberIdConfigured: Boolean(phoneNumberId),
      accessTokenValid: Boolean(waTokenLast4),
      webhookVerified: Boolean(doc?.whatsappConfig.webhookVerified || waVerifyLast4),
      approvedTemplatesSynced: Boolean(doc?.whatsappConfig.approvedTemplatesSynced),
      webhookUrl:
        doc?.whatsappConfig.webhookUrl || 'https://your-domain.example/api/webhooks/whatsapp',
      verifyTokenLast4: waVerifyLast4,
      phoneNumberId,
      businessAccountId,
    },
    messaging: doc?.messaging ?? {
      defaultLanguage: 'English',
      defaultTone: 'Friendly',
      dailySendCap: 35,
      sendingWindowStart: '10:00',
      sendingWindowEnd: '18:00',
      timezone: 'Asia/Kolkata',
    },
    campaignPreferences: doc?.campaignPreferences ?? {
      requireManualApproval: true,
      pauseOnHighFailureRate: true,
      failureThresholdPercent: 15,
      excludePreviouslyContactedDays: 60,
    },
    account: doc?.account ?? {
      fullName: env.WORKSPACE_ADMIN_NAME,
      email: env.WORKSPACE_ADMIN_EMAIL,
      businessBrandName: 'CraftWeb Studio',
      portfolioUrl: '',
      workspaceName: 'Personal Lead Workspace',
    },
  };
}

export class SettingsService {
  public async getSettings(auth: AuthUser): Promise<AppSettings> {
    const monthKey = new Date().toISOString().slice(0, 7);
    const [doc, usageAgg] = await Promise.all([
      WorkspaceSettingsModel.findOne({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
      }).lean(),
      ApiUsageModel.aggregate<{ _id: string; total: number }>([
        { $match: { userId: auth.userId, workspaceId: auth.workspaceId, monthKey } },
        { $group: { _id: '$provider', total: { $sum: '$requestCount' } } },
      ]),
    ]);

    const monthUsageMap = new Map(usageAgg.map((u) => [u._id, u.total]));
    return buildMaskedAppSettings({ doc, monthUsageMap });
  }

  public async updateSettings(
    auth: AuthUser,
    payload: UpdateSettingsRequest,
  ): Promise<AppSettings> {
    const updateSet: Record<string, unknown> = {};

    if (payload.messaging) updateSet.messaging = payload.messaging;
    if (payload.campaignPreferences) updateSet.campaignPreferences = payload.campaignPreferences;
    if (payload.account) updateSet.account = payload.account;

    if (payload.whatsappConfig) {
      if (payload.whatsappConfig.phoneNumberId !== undefined) {
        updateSet['whatsappConfig.phoneNumberId'] = payload.whatsappConfig.phoneNumberId;
      }
      if (payload.whatsappConfig.businessAccountId !== undefined) {
        updateSet['whatsappConfig.businessAccountId'] = payload.whatsappConfig.businessAccountId;
      }
      if (payload.whatsappConfig.webhookUrl !== undefined) {
        updateSet['whatsappConfig.webhookUrl'] = payload.whatsappConfig.webhookUrl;
      }
    }

    if (payload.secrets) {
      if (payload.secrets.geminiApiKey?.trim()) {
        const key = payload.secrets.geminiApiKey.trim();
        updateSet['encryptedSecrets.geminiApiKeyEnc'] = encryptSecret(key);
        updateSet['encryptedSecrets.geminiKeyLast4'] = maskSecretLast4(key);
      }
      if (payload.secrets.placesApiKey?.trim()) {
        const key = payload.secrets.placesApiKey.trim();
        updateSet['encryptedSecrets.placesApiKeyEnc'] = encryptSecret(key);
        updateSet['encryptedSecrets.placesKeyLast4'] = maskSecretLast4(key);
      }
      if (payload.secrets.whatsappAccessToken?.trim()) {
        const key = payload.secrets.whatsappAccessToken.trim();
        updateSet['encryptedSecrets.whatsappAccessTokenEnc'] = encryptSecret(key);
        updateSet['encryptedSecrets.whatsappTokenLast4'] = maskSecretLast4(key);
      }
      if (payload.secrets.whatsappAppSecret?.trim()) {
        updateSet['encryptedSecrets.whatsappAppSecretEnc'] = encryptSecret(
          payload.secrets.whatsappAppSecret.trim(),
        );
      }
      if (payload.secrets.whatsappVerifyToken?.trim()) {
        const key = payload.secrets.whatsappVerifyToken.trim();
        updateSet['encryptedSecrets.whatsappVerifyTokenEnc'] = encryptSecret(key);
        updateSet['encryptedSecrets.whatsappVerifyLast4'] = maskSecretLast4(key);
        updateSet['whatsappConfig.webhookVerified'] = true;
      }
    }

    await WorkspaceSettingsModel.findOneAndUpdate(
      { userId: auth.userId, workspaceId: auth.workspaceId },
      { $set: updateSet },
      { upsert: true, new: true },
    );

    await AuditLogModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      action: 'settings.updated',
      targetType: 'settings',
      targetId: auth.workspaceId,
      summary: 'Updated workspace configuration / encrypted credentials',
      metadata: { updatedSecrets: Boolean(payload.secrets) },
    });

    return this.getSettings(auth);
  }

  public async testConnection(
    auth: AuthUser,
    provider: 'gemini' | 'places' | 'whatsapp',
    fetchImpl: typeof fetch = fetch,
  ): Promise<{ provider: string; status: IntegrationConnectionStatus; message: string }> {
    const creds = await resolveWorkspaceCredentials(auth);

    if (provider === 'gemini') {
      if (!creds.geminiApiKey) {
        return {
          provider,
          status: 'not_connected',
          message: 'No Gemini API key configured. Add it in .env or paste it above and click Save.',
        };
      }
      const last4 = maskSecretLast4(creds.geminiApiKey) ?? '****';
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(creds.geminiApiKey)}`;
        const response = await fetchImpl(endpoint, {
          method: 'GET',
          signal: AbortSignal.timeout(4500),
        });
        if (response.ok) {
          return {
            provider,
            status: 'connected',
            message: `Verified live connection to Google Gemini API (•••• ${last4}).`,
          };
        }
        if (response.status === 429) {
          return {
            provider,
            status: 'error',
            message: `Gemini key •••• ${last4} is valid, but quota is currently exhausted (HTTP 429).`,
          };
        }
        return {
          provider,
          status: 'error',
          message: `Google Gemini rejected key •••• ${last4} (HTTP ${response.status}). Check your AI Studio key.`,
        };
      } catch (err) {
        return {
          provider,
          status: 'error',
          message: `Key •••• ${last4} is saved, but live check failed: ${err instanceof Error ? err.message : 'network unreachable'}.`,
        };
      }
    }

    if (provider === 'places') {
      if (!creds.placesApiKey) {
        return {
          provider,
          status: 'not_connected',
          message:
            'No Google Places API key configured. Add it in .env or paste it above and click Save.',
        };
      }
      const last4 = maskSecretLast4(creds.placesApiKey) ?? '****';
      try {
        const response = await fetchImpl('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': creds.placesApiKey,
            'X-Goog-FieldMask': 'places.id',
          },
          body: JSON.stringify({ textQuery: 'cafe in Surat', pageSize: 1 }),
          signal: AbortSignal.timeout(4500),
        });
        if (response.ok) {
          return {
            provider,
            status: 'connected',
            message: `Verified live connection to Google Places API (•••• ${last4}).`,
          };
        }
        return {
          provider,
          status: 'error',
          message: `Google Places returned HTTP ${response.status} for key •••• ${last4}. Verify Places API (New) and billing are enabled.`,
        };
      } catch (err) {
        return {
          provider,
          status: 'error',
          message: `Key •••• ${last4} is saved, but live check failed: ${err instanceof Error ? err.message : 'network unreachable'}.`,
        };
      }
    }

    // WhatsApp Cloud API verification
    if (!creds.whatsappAccessToken || !creds.whatsappPhoneNumberId) {
      return {
        provider,
        status: 'not_connected',
        message: 'Provide both WhatsApp Access Token and Phone Number ID first, then save.',
      };
    }
    const last4 = maskSecretLast4(creds.whatsappAccessToken) ?? '****';
    try {
      const endpoint = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${encodeURIComponent(creds.whatsappPhoneNumberId)}?fields=verified_name,display_phone_number`;
      const response = await fetchImpl(endpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${creds.whatsappAccessToken}` },
        signal: AbortSignal.timeout(4500),
      });
      if (response.ok) {
        return {
          provider,
          status: 'connected',
          message: `Verified live connection to WhatsApp Cloud API (token •••• ${last4}).`,
        };
      }
      return {
        provider,
        status: 'error',
        message: `Meta Graph API returned HTTP ${response.status} for Phone Number ID ${creds.whatsappPhoneNumberId}.`,
      };
    } catch (err) {
      return {
        provider,
        status: 'error',
        message: `Token •••• ${last4} is saved, but live check failed: ${err instanceof Error ? err.message : 'network unreachable'}.`,
      };
    }
  }
}
