import type { GeminiProposalOutput, MessageLanguage, MessageTone } from '@lead-finder/shared';

export interface AiGenerationInput {
  businessName: string;
  category: string;
  features: readonly string[];
  language: MessageLanguage;
  tone: MessageTone;
  /** The draft being replaced on "Regenerate"; the new one must read differently. */
  avoidMessage?: string;
}

export interface AiMessageProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  generateMessage(input: AiGenerationInput): Promise<GeminiProposalOutput>;
}
