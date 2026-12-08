import type { GeminiProposalOutput, MessageLanguage, MessageTone } from '@lead-finder/shared';

export interface AiGenerationInput {
  businessName: string;
  category: string;
  city: string;
  features: readonly string[];
  language: MessageLanguage;
  tone: MessageTone;
}

export interface AiMessageProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  generateMessage(input: AiGenerationInput): Promise<GeminiProposalOutput>;
}
