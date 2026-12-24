import { z } from 'zod';
import { GeminiProposalOutputSchema } from '@lead-finder/shared';
import type { GeminiProposalOutput, MessageLanguage, MessageTone } from '@lead-finder/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { AiGenerationInput, AiMessageProvider } from './aiProvider.interface.js';

const GeminiRawResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional(), thought: z.boolean().optional() }))
              .optional(),
          })
          .optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
});

/**
 * Selling angles. One is picked at random per generation so drafts (and regenerations)
 * do not all open the same way.
 */
export const MESSAGE_ANGLES = [
  'People look a business up on Google before visiting or calling; without a website they often pick a competitor that has one.',
  'A simple website makes a business look established and trustworthy to new customers who have never heard of it.',
  'A website lets customers see what they offer and contact them on WhatsApp in one tap, even after closing hours.',
  'Offer to make a free sample homepage for them first, so they can see it before deciding anything.',
  'Customers searching "near me" for this kind of business find the ones with a website first.',
] as const;

const LANGUAGE_RULES: Record<MessageLanguage, string> = {
  English: 'Write in simple, natural Indian English.',
  Hindi:
    'Write in natural, conversational Hindi (Devanagari script), the way a person types on WhatsApp. Common English words like website, online, Google, WhatsApp, design may stay in English. Speak as "हम" (we), so no verb depends on the sender\'s gender.',
  Gujarati:
    'Write in natural, conversational Gujarati (Gujarati script), the way a person types on WhatsApp. Common English words like website, online, Google, WhatsApp, design may stay in English.',
};

const TONE_RULES: Record<MessageTone, string> = {
  Friendly: 'Warm and friendly, like a helpful local person, never pushy.',
  Professional: 'Polite and professional, confident but not formal or stiff.',
};

const OPT_OUT_LINE: Record<MessageLanguage, string> = {
  English: 'Reply STOP to opt out.',
  Hindi: 'मैसेज बंद करने के लिए STOP लिखें।',
  Gujarati: 'મેસેજ બંધ કરવા STOP લખો.',
};

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    businessName: { type: 'STRING' },
    suggestedFeatures: { type: 'ARRAY', items: { type: 'STRING' } },
    message: { type: 'STRING' },
  },
  required: ['businessName', 'suggestedFeatures', 'message'],
} as const;

export function buildProposalPrompt(input: AiGenerationInput, angle: string): string {
  const lines = [
    'You write the FIRST WhatsApp message a freelance web designer sends to a local business that has no website.',
    'The goal: get a reply. It must feel personal and human, not like a template or an ad.',
    '',
    `Business name: ${input.businessName}`,
    `Type of business: ${input.category}`,
    `Website sections that suit this business: ${input.features.slice(0, 4).join(', ')}`,
    `Angle to use: ${angle}`,
    '',
    'Structure (3 short parts, separated by blank lines):',
    `1. Greet them by business name once (you may wrap the name in *asterisks* for WhatsApp bold), then one line that shows you understand a ${input.category} business and noticed they have no website.`,
    '2. One concrete benefit for THIS kind of business, using at most two of the sections above in plain words.',
    '3. One easy yes/no question as the call to action (for example offering a free sample design or a quick look).',
    `Then end with this exact line on its own: "${OPT_OUT_LINE[input.language]}"`,
    '',
    'Rules:',
    `- ${LANGUAGE_RULES[input.language]}`,
    `- Tone: ${TONE_RULES[input.tone]}`,
    '- 35 to 65 words in total, including the opt-out line. Short sentences.',
    '- Do NOT mention any city, area, street, address or location.',
    '- Do NOT invent facts: no ratings, reviews, prices, discounts, years in business, awards, statistics or guarantees.',
    '- Do NOT invent a sender name or company name, and do not add a signature.',
    '- No links, no hashtags, no ALL CAPS, at most one emoji.',
    '- Avoid cliches like "I hope this message finds you well", "Dear Sir/Madam", "in today\'s digital world", "boost your business".',
    '',
    'Return JSON with: businessName (as given), suggestedFeatures (2 to 4 short website sections you referred to or recommend), message (the full WhatsApp text).',
  ];

  if (input.avoidMessage?.trim()) {
    lines.push(
      '',
      'The user rejected this previous draft. Write a clearly different one: different opening line, different benefit and a different question. Previous draft:',
      `"""${input.avoidMessage.trim()}"""`,
    );
  }

  return lines.join('\n');
}

/** Google's own error text (e.g. "API key not valid"), short and without the key. */
export function describeGeminiError(errorText: string, apiKey: string): string {
  let reason = errorText;
  try {
    const parsed = JSON.parse(errorText) as { error?: { message?: unknown; status?: unknown } };
    const message = typeof parsed.error?.message === 'string' ? parsed.error.message : '';
    const status = typeof parsed.error?.status === 'string' ? parsed.error.status : '';
    if (message || status) reason = [status, message].filter(Boolean).join(': ');
  } catch {
    // Not JSON: keep the raw text.
  }
  if (apiKey) reason = reason.split(apiKey).join('••••');
  reason = reason.replace(/\s+/g, ' ').trim();
  return reason.length > 220 ? `${reason.slice(0, 217)}...` : reason;
}

/**
 * Gemini 2.5 Flash models think before answering by default. A short sales message does
 * not need it, and thinking can use up the output budget, so it is turned off for them.
 * Other models keep their defaults (2.5 Pro, for one, rejects a zero budget).
 */
export function thinkingConfigFor(model: string): { thinkingBudget: number } | undefined {
  return /^gemini-2\.5-flash/i.test(model.trim()) ? { thinkingBudget: 0 } : undefined;
}

export function pickAngle(random: () => number = Math.random): string {
  const index = Math.floor(random() * MESSAGE_ANGLES.length) % MESSAGE_ANGLES.length;
  return MESSAGE_ANGLES[index] ?? MESSAGE_ANGLES[0];
}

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

    const prompt = buildProposalPrompt(input, pickAngle());
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          // High enough to give real variety on every regenerate.
          temperature: 0.95,
          topP: 0.95,
          // Gemini 2.5+ counts its internal "thinking" against this limit; a small cap
          // leaves no room for the answer and the reply comes back empty.
          maxOutputTokens: 2048,
          ...(thinkingConfigFor(this.model)
            ? { thinkingConfig: thinkingConfigFor(this.model) }
            : {}),
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      const reason = describeGeminiError(errorText, this.apiKey);
      if (response.status === 429) {
        throw new AppError(
          429,
          'GEMINI_QUOTA_EXCEEDED',
          `Gemini quota or rate limit reached (HTTP 429)${reason ? `: ${reason}` : ''}`,
          errorText,
        );
      }
      throw new AppError(
        502,
        'GEMINI_UPSTREAM_ERROR',
        `Gemini API returned HTTP ${response.status}${reason ? `: ${reason}` : '.'}`,
        errorText,
      );
    }

    const rawJson: unknown = await response.json();
    const rawEnvelope = GeminiRawResponseSchema.safeParse(rawJson);
    const candidate = rawEnvelope.success ? rawEnvelope.data.candidates?.[0] : undefined;
    // Skip "thought" parts some models return alongside the answer.
    const textContent = (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought && part.text)
      .map((part) => part.text)
      .join('')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');

    if (!textContent) {
      throw new AppError(
        502,
        'GEMINI_EMPTY_RESPONSE',
        `Gemini returned no message content${candidate?.finishReason ? ` (finish reason: ${candidate.finishReason})` : ''}.`,
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(textContent);
    } catch {
      throw new AppError(
        502,
        'GEMINI_INVALID_JSON',
        `Gemini output was not valid JSON${candidate?.finishReason ? ` (finish reason: ${candidate.finishReason})` : ''}.`,
      );
    }

    // Forgive small slips (too many or blank feature names) instead of discarding the message.
    if (parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson)) {
      const draft = parsedJson as Record<string, unknown>;
      if (Array.isArray(draft.suggestedFeatures)) {
        const cleaned = draft.suggestedFeatures
          .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          .map((f) => f.trim())
          .slice(0, 5);
        draft.suggestedFeatures = cleaned.length > 0 ? cleaned : input.features.slice(0, 3);
      }
      if (typeof draft.businessName !== 'string' || !draft.businessName.trim()) {
        draft.businessName = input.businessName;
      }
    }

    const validated = GeminiProposalOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      const issue = validated.error.issues[0];
      throw new AppError(
        502,
        'GEMINI_SCHEMA_MISMATCH',
        `Gemini JSON did not match proposal schema${issue ? ` (${issue.path.join('.') || 'root'}: ${issue.message})` : ''}.`,
        validated.error.message,
      );
    }

    return { ...validated.data, message: validated.data.message.trim() };
  }
}
