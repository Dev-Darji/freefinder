import { z } from 'zod';
import { GeminiProposalOutputSchema } from '@lead-finder/shared';
import type { GeminiProposalOutput } from '@lead-finder/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { AiGenerationInput, AiMessageProvider } from './aiProvider.interface.js';

const GeminiRawResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z.array(z.object({ text: z.string().optional() })).optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

export class GeminiMessageProvider implements AiMessageProvider {
  public readonly providerName = 'gemini';
  private readonly apiKey: string;
  private readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(
    apiKey: string = env.GEMINI_API_KEY,
    model: string = env.GEMINI_MODEL,
    fetchImpl: typeof fetch = fetch,
  ) {
    this.apiKey = apiKey.trim();
    this.model = model;
    this.fetchImpl = fetchImpl;
  }

  public isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  public async generateMessage(input: AiGenerationInput): Promise<GeminiProposalOutput> {
    if (!this.isConfigured()) {
      throw new AppError(503, 'GEMINI_NOT_CONFIGURED', 'Google Gemini API key is not configured.');
    }

    const prompt = [
      'Write a short, polite WhatsApp website development proposal.',
      'Return strict JSON with keys: businessName, suggestedFeatures (array of strings), message.',
      'Rules:',
      '- Language: ' + input.language,
      '- Tone: ' + input.tone,
      '- Do NOT invent ratings, prices, awards, or years in business.',
      '- Include a clear STOP opt-out sentence at the end.',
      `Business: ${input.businessName}`,
      `Category: ${input.category}`,
      `City: ${input.city}`,
      `Features: ${input.features.slice(0, 4).join(', ')}`,
    ].join('\n');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
          maxOutputTokens: 280,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      if (response.status === 429) {
        throw new AppError(
          429,
          'GEMINI_QUOTA_EXCEEDED',
          'Gemini AI quota exhausted. Falling back to saved templates.',
          errorText,
        );
      }
      throw new AppError(
        502,
        'GEMINI_UPSTREAM_ERROR',
        `Gemini API returned HTTP ${response.status}.`,
        errorText,
      );
    }

    const rawJson: unknown = await response.json();
    const rawEnvelope = GeminiRawResponseSchema.safeParse(rawJson);
    const textContent = rawEnvelope.success
      ? rawEnvelope.data.candidates?.[0]?.content?.parts?.[0]?.text
      : undefined;

    if (!textContent) {
      throw new AppError(502, 'GEMINI_EMPTY_RESPONSE', 'Gemini returned no message content.');
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(textContent);
    } catch {
      throw new AppError(502, 'GEMINI_INVALID_JSON', 'Gemini output was not valid JSON.');
    }

    const validated = GeminiProposalOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AppError(
        502,
        'GEMINI_SCHEMA_MISMATCH',
        'Gemini JSON did not match proposal schema.',
        validated.error.message,
      );
    }

    return validated.data;
  }
}
