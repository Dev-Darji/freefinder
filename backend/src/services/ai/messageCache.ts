import crypto from 'node:crypto';
import { CATEGORY_FEATURES_MAP } from '@lead-finder/shared';
import type { MessageLanguage, MessageTone } from '@lead-finder/shared';

// Bump when the prompt or built-in templates change, so old cached drafts are not reused.
export const MESSAGE_TEMPLATE_VERSION = 'v3';

export function getMappedFeaturesForCategory(category: string): readonly string[] {
  const mapped = CATEGORY_FEATURES_MAP[category];
  if (mapped && mapped.length > 0) {
    return mapped.slice(0, 4);
  }
  return (
    CATEGORY_FEATURES_MAP['Other local businesses'] ?? [
      'Services overview',
      'Work gallery',
      'Location & hours',
      'Quick enquiry form',
    ]
  );
}

export function buildMessageCacheKey(params: {
  leadId: string;
  language: MessageLanguage;
  tone: MessageTone;
  features: readonly string[];
  templateVersion?: string;
}): string {
  const version = params.templateVersion ?? MESSAGE_TEMPLATE_VERSION;
  const canonical = [
    params.leadId.trim(),
    params.language,
    params.tone,
    params.features.map((f) => f.trim().toLowerCase()).join('|'),
    version,
  ].join('::');

  return crypto.createHash('sha256').update(canonical).digest('hex');
}
