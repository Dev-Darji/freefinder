import type { BusinessDiscoveryItem, DiscoverySearchRequest } from '@lead-finder/shared';

export interface ProviderSearchOutput {
  items: BusinessDiscoveryItem[];
  nextPageToken: string | null;
  apiCallsMade: number;
}

/** Result of one small search made by autopilot. */
export interface ExploreOutput {
  /** Businesses without a website of their own. */
  items: BusinessDiscoveryItem[];
  /** Every business returned, including those with a website. */
  seen: number;
  apiCallsMade: number;
}

export interface BusinessDiscoveryProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  searchBusinesses(request: DiscoverySearchRequest): Promise<ProviderSearchOutput>;
  /** Search phrases that together cover a category; autopilot goes through them in order. */
  explorePhrases?(category: string): readonly string[];
  explorePhrase?(phrase: string, city: string, category: string): Promise<ExploreOutput>;
}
