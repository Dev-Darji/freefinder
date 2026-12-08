import type { BusinessDiscoveryItem, DiscoverySearchRequest } from '@lead-finder/shared';

export interface ProviderSearchOutput {
  items: BusinessDiscoveryItem[];
  nextPageToken: string | null;
  apiCallsMade: number;
}

export interface BusinessDiscoveryProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  searchBusinesses(request: DiscoverySearchRequest): Promise<ProviderSearchOutput>;
}
