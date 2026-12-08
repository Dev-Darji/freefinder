import { describe, expect, it } from 'vitest';
import { isWithinSendingWindow } from '../src/services/campaigns/campaign.service.js';
import { buildMaskedAppSettings } from '../src/services/settings/settings.service.js';
import { decryptSecret, encryptSecret, maskSecretLast4 } from '../src/utils/crypto.js';

describe('Campaign sending windows, secret encryption, and masked settings', () => {
  it('checks campaign sending window bounds accurately', () => {
    const inside = new Date('2026-12-08T12:30:00');
    const outside = new Date('2026-12-08T21:15:00');
    expect(isWithinSendingWindow('10:00', '18:00', inside)).toBe(true);
    expect(isWithinSendingWindow('10:00', '18:00', outside)).toBe(false);
  });

  it('encrypts and decrypts API secrets with AES-256-GCM and masks to last 4 chars', () => {
    const rawKey = 'AIzaSyFakeSecretTestKey9K4M';
    const encrypted = encryptSecret(rawKey);
    expect(encrypted).not.toContain(rawKey);
    expect(decryptSecret(encrypted)).toBe(rawKey);
    expect(maskSecretLast4(rawKey)).toBe('9K4M');
  });

  it('never returns full plaintext secrets in AppSettings responses', () => {
    const encryptedGemini = encryptSecret('secret-gemini-1234ABCD');
    const settings = buildMaskedAppSettings({
      doc: {
        userId: 'u-1',
        workspaceId: 'w-1',
        messaging: {
          defaultLanguage: 'English',
          defaultTone: 'Friendly',
          dailySendCap: 35,
          sendingWindowStart: '10:00',
          sendingWindowEnd: '18:00',
          timezone: 'Asia/Kolkata',
        },
        campaignPreferences: {
          requireManualApproval: true,
          pauseOnHighFailureRate: true,
          failureThresholdPercent: 15,
          excludePreviouslyContactedDays: 60,
        },
        account: {
          fullName: 'Dev Darji',
          email: 'owner@example.com',
          businessBrandName: 'CraftWeb Studio',
          portfolioUrl: '',
          workspaceName: 'Personal',
        },
        whatsappConfig: {
          phoneNumberId: '1049283',
          businessAccountId: '2938475',
          webhookUrl: 'https://example.com/webhook',
          webhookVerified: true,
          approvedTemplatesSynced: true,
        },
        encryptedSecrets: {
          geminiApiKeyEnc: encryptedGemini,
          geminiKeyLast4: 'ABCD',
          placesApiKeyEnc: null,
          placesKeyLast4: null,
          whatsappAccessTokenEnc: null,
          whatsappTokenLast4: null,
          whatsappAppSecretEnc: null,
          whatsappVerifyTokenEnc: null,
          whatsappVerifyLast4: null,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      monthUsageMap: new Map([['gemini', 42]]),
    });

    const jsonStr = JSON.stringify(settings);
    expect(jsonStr).not.toContain('secret-gemini-1234ABCD');
    expect(jsonStr).not.toContain(encryptedGemini);
    const geminiCard = settings.integrations.find((i) => i.provider === 'gemini');
    expect(geminiCard?.maskedKeyLast4).toBe('ABCD');
    expect(geminiCard?.quotaUsed).toBe(42);
  });
});
