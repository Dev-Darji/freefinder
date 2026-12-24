import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import {
  GeminiMessageProvider,
  buildProposalPrompt,
  describeGeminiError,
  stripOptOutLines,
  thinkingConfigFor,
} from '../src/services/ai/geminiProvider.js';
import {
  buildMessageCacheKey,
  getMappedFeaturesForCategory,
} from '../src/services/ai/messageCache.js';
import {
  BUILTIN_FALLBACK_TEMPLATES,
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
      features: ['Digital Menu', 'Food Gallery'],
      language: 'English',
      tone: 'Friendly',
    });

    expect(result.businessName).toBe('Royal Spice Restaurant');
    // The ad-style opt-out sentence the model added is removed.
    expect(result.message).toBe(
      'Hello Royal Spice Restaurant! Would you like to preview a website demo?',
    );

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
        features: ['Digital Menu'],
        language: 'Hindi',
        tone: 'Professional',
      }),
    ).rejects.toThrow(AppError);
  });

  it('renders every built-in fallback short, with the business name, no location and no STOP line', () => {
    for (const lang of ['English', 'Hindi', 'Gujarati'] as const) {
      for (const tone of ['Friendly', 'Professional'] as const) {
        const variants = BUILTIN_FALLBACK_TEMPLATES[lang][tone];
        expect(variants.length).toBeGreaterThanOrEqual(2);
        for (const tpl of variants) {
          expect(tpl).not.toContain('{{city}}');
          const rendered = renderTemplateBody({
            templateBody: tpl,
            businessName: 'Royal Spice',
            city: 'Surat',
            features: ['Digital menu', 'Food gallery'],
          });
          expect(rendered).toContain('Royal Spice');
          expect(rendered).not.toContain('Surat');
          expect(rendered).not.toContain('STOP');
          expect(rendered).not.toMatch(/\{\{|\}\}/);
          expect(rendered.split(/\s+/).length).toBeLessThanOrEqual(45);
          expect(rendered).toMatch(/free sample/i);
        }
      }
    }
  });

  it('picks different built-in variants so regenerating a template changes the text', () => {
    const first = buildBuiltinFallbackTemplate('English', 'Friendly', () => 0);
    const last = buildBuiltinFallbackTemplate('English', 'Friendly', () => 0.99);
    expect(first).not.toBe(last);
  });

  it('builds a prompt without location that asks for a different draft on regenerate', () => {
    const input = {
      businessName: 'Royal Spice',
      category: 'Restaurants',
      features: ['Digital menu', 'Food gallery'],
      language: 'Hindi' as const,
      tone: 'Friendly' as const,
    };
    const prompt = buildProposalPrompt(input, 'Angle A');
    expect(prompt).toContain('Royal Spice');
    expect(prompt).toContain('Angle A');
    expect(prompt).toContain('Do NOT mention any city');
    expect(prompt).toContain('Do NOT add any opt-out');
    expect(prompt).toContain('25 to 45 words');
    expect(prompt).not.toContain('previous draft');

    const regen = buildProposalPrompt({ ...input, avoidMessage: 'Old draft text' }, 'Angle B');
    expect(regen).toContain('Old draft text');
    expect(regen).toContain('clearly different');
  });

  it('asks Gemini for varied output with room for thinking, and skips thought parts', async () => {
    const answer = {
      businessName: 'Royal Spice',
      suggestedFeatures: ['Digital menu'],
      message: 'Hi *Royal Spice*! Want a free sample website? Reply STOP to opt out.',
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'thinking...', thought: true }, { text: JSON.stringify(answer) }],
              },
              finishReason: 'STOP',
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const provider = new GeminiMessageProvider('key', 'gemini-2.5-flash', fetchMock);
    const result = await provider.generateMessage({
      businessName: 'Royal Spice',
      category: 'Restaurants',
      features: ['Digital menu'],
      language: 'English',
      tone: 'Friendly',
      avoidMessage: 'Previous text',
    });
    expect(result.message).toBe('Hi *Royal Spice*! Want a free sample website?');

    const init = fetchMock.mock.calls[0]?.[1];
    const rawBody = init?.body;
    const sent = JSON.parse(typeof rawBody === 'string' ? rawBody : '{}') as {
      contents: Array<{ parts: Array<{ text: string }> }>;
      generationConfig: { temperature: number; maxOutputTokens: number };
    };
    expect(sent.generationConfig.temperature).toBeGreaterThanOrEqual(0.8);
    expect(sent.generationConfig.maxOutputTokens).toBeGreaterThanOrEqual(1024);
    expect(sent.contents[0]?.parts[0]?.text).toContain('Previous text');
  });

  it('reports the finish reason when Gemini returns no answer text', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(JSON.stringify({ candidates: [{ finishReason: 'MAX_TOKENS' }] }), {
        status: 200,
      }),
    );
    const provider = new GeminiMessageProvider('key', 'gemini-2.5-flash', fetchMock);
    await expect(
      provider.generateMessage({
        businessName: 'Royal Spice',
        category: 'Restaurants',
        features: ['Digital menu'],
        language: 'English',
        tone: 'Friendly',
      }),
    ).rejects.toThrow(/MAX_TOKENS/);
  });

  it("puts Google's reason in the error, without the API key", async () => {
    const googleError = JSON.stringify({
      error: {
        code: 400,
        message: 'API key not valid. Please pass a valid API key. key=secret-key-123',
        status: 'INVALID_ARGUMENT',
      },
    });
    expect(describeGeminiError(googleError, 'secret-key-123')).toBe(
      'INVALID_ARGUMENT: API key not valid. Please pass a valid API key. key=••••',
    );

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(googleError, { status: 400 }));
    const provider = new GeminiMessageProvider('secret-key-123', 'gemini-2.5-flash', fetchMock);
    const failure = provider.generateMessage({
      businessName: 'Royal Spice',
      category: 'Restaurants',
      features: ['Digital menu'],
      language: 'English',
      tone: 'Friendly',
    });
    await expect(failure).rejects.toThrow(/HTTP 400: INVALID_ARGUMENT: API key not valid/);
    await expect(failure).rejects.not.toThrow(/secret-key-123/);
  });

  it('turns thinking off only for Gemini 2.5 Flash models', () => {
    expect(thinkingConfigFor('gemini-2.5-flash')).toEqual({ thinkingBudget: 0 });
    expect(thinkingConfigFor('gemini-2.5-flash-lite')).toEqual({ thinkingBudget: 0 });
    expect(thinkingConfigFor('gemini-2.5-pro')).toBeUndefined();
    expect(thinkingConfigFor('gemini-2.0-flash')).toBeUndefined();
  });

  it('keeps the message when Gemini returns too many or blank feature names', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      businessName: '',
                      suggestedFeatures: ['A', ' ', 'B', 'C', 'D', 'E', 'F'],
                      message: 'Hi *Royal Spice*! Free sample website? Reply STOP to opt out.',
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
    const provider = new GeminiMessageProvider('key', 'gemini-2.5-flash', fetchMock);
    const result = await provider.generateMessage({
      businessName: 'Royal Spice',
      category: 'Restaurants',
      features: ['Digital menu'],
      language: 'English',
      tone: 'Friendly',
    });
    expect(result.businessName).toBe('Royal Spice');
    expect(result.suggestedFeatures).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('removes ad-style opt-out sentences in English, Hindi and Gujarati, and keeps the rest', () => {
    expect(
      stripOptOutLines(
        'Hi *Royal Spice*! A website would help.\n\nShall I make a free sample?\n\nReply STOP to opt out.',
      ),
    ).toBe('Hi *Royal Spice*! A website would help.\n\nShall I make a free sample?');
    expect(stripOptOutLines('Shall I make a free sample? Reply STOP to opt out.')).toBe(
      'Shall I make a free sample?',
    );
    expect(stripOptOutLines('क्या हम free sample बना दें?\n\nमैसेज बंद करने के लिए STOP लिखें।')).toBe(
      'क्या हम free sample बना दें?',
    );
    expect(stripOptOutLines('શું હું free sample બનાવી આપું?\n\nમેસેજ બંધ કરવા STOP લખો.')).toBe(
      'શું હું free sample બનાવી આપું?',
    );
    const clean =
      'Hi *Glow Studio*! Customers could see your services.\n\nCan I make a free sample?';
    expect(stripOptOutLines(clean)).toBe(clean);
  });
});
