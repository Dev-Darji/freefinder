import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import { GeminiMessageProvider } from '../src/services/ai/geminiProvider.js';
import {
  buildMessageCacheKey,
  getMappedFeaturesForCategory,
} from '../src/services/ai/messageCache.js';
import {
  buildBuiltinFallbackTemplate,
  renderTemplateBody,
} from '../src/services/studio/studio.service.js';

describe('Category feature mapping, cache key, and Gemini AI provider', () => {
  it('maps categories deterministically without AI', () => {
    const restFeatures = getMappedFeaturesForCategory('Restaurants');
    expect(restFeatures).toContain('Digital menu');

    const fallbackFeatures = getMappedFeaturesForCategory('Unknown Custom Niche');
    expect(fallbackFeatures.length).toBeGreaterThanOrEqual(3);
  });

  it('produces deterministic SHA-256 cache keys sensitive to inputs', () => {
    const key1 = buildMessageCacheKey({
      leadId: 'lead-1',
      language: 'English',
      tone: 'Friendly',
      features: ['Digital menu', 'Food gallery'],
    });
    const key2 = buildMessageCacheKey({
      leadId: 'lead-1',
      language: 'English',
      tone: 'Friendly',
      features: ['Digital menu', 'Food gallery'],
    });
    const key3 = buildMessageCacheKey({
      leadId: 'lead-1',
      language: 'Gujarati',
      tone: 'Friendly',
      features: ['Digital menu', 'Food gallery'],
    });

    expect(key1).toBe(key2);
    expect(key1).not.toBe(key3);
    expect(key1).toHaveLength(64);
  });

  it('validates Gemini JSON output with Zod and reports 429 quota exhaustion cleanly', async () => {
    const fetchOk = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      businessName: 'Royal Spice Restaurant',
                      suggestedFeatures: ['Digital Menu', 'Food Gallery'],
                      message:
                        'Hello Royal Spice Restaurant! Would you like to preview a website demo? Reply STOP to opt out.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const provider = new GeminiMessageProvider('test-gemini-key', 'gemini-2.0-flash', fetchOk);
    const result = await provider.generateMessage({
      businessName: 'Royal Spice Restaurant',
      category: 'Restaurants',
      city: 'Surat',
      features: ['Digital Menu', 'Food Gallery'],
      language: 'English',
      tone: 'Friendly',
    });

    expect(result.businessName).toBe('Royal Spice Restaurant');
    expect(result.message).toContain('STOP');

    const fetchQuota = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Quota exhausted', { status: 429 }));
    const quotaProvider = new GeminiMessageProvider(
      'test-gemini-key',
      'gemini-2.0-flash',
      fetchQuota,
    );
    await expect(
      quotaProvider.generateMessage({
        businessName: 'Royal Spice',
        category: 'Restaurants',
        city: 'Surat',
        features: ['Digital Menu'],
        language: 'Hindi',
        tone: 'Professional',
      }),
    ).rejects.toThrowError(AppError);
  });

  it('renders multilingual fallback templates cleanly with STOP line', () => {
    for (const lang of ['English', 'Hindi', 'Gujarati'] as const) {
      const tpl = buildBuiltinFallbackTemplate(lang, 'Friendly');
      const rendered = renderTemplateBody({
        templateBody: tpl,
        businessName: 'Royal Spice',
        city: 'Surat',
        features: ['Digital menu', 'Food gallery'],
      });
      expect(rendered).toContain('Royal Spice');
      expect(rendered).toContain('Surat');
      expect(rendered).toContain('STOP');
    }
  });
});
