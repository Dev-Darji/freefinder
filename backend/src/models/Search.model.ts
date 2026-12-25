import mongoose, { Schema } from 'mongoose';
import type { HydratedDocument, Model } from 'mongoose';
import type { BusinessDiscoveryItem, WebsiteEvidence, WebsiteStatus } from '@lead-finder/shared';
import { WebsiteStatusEnum } from '@lead-finder/shared';

export interface SearchDocumentAttrs {
  userId: string;
  workspaceId: string;
  city: string;
  category: string;
  radiusKm: number;
  websiteStatusFilter: WebsiteStatus | 'ALL';
  maxResults: number;
  totalFound: number;
  withoutWebsiteCount: number;
  deduplicatedCount: number;
  nextPageToken: string | null;
  cachedItems: BusinessDiscoveryItem[];
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type SearchDocument = HydratedDocument<SearchDocumentAttrs>;

const CachedEvidenceSubSchema = new Schema<WebsiteEvidence>(
  {
    checkedUrl: { type: String, default: null },
    normalisedDomain: { type: String, default: null },
    httpStatus: { type: Number, default: null },
    reason: { type: String, required: true },
    denylistMatched: { type: Boolean, required: true, default: false },
    checkedAt: { type: String, required: true },
    sourcesChecked: { type: [String], default: [] },
  },
  { _id: false },
);

const CachedDiscoveryItemSubSchema = new Schema<BusinessDiscoveryItem>(
  {
    id: { type: String, required: true },
    placeId: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    phone: { type: String, default: null },
    officialWebsite: { type: String, default: null },
    mapLink: { type: String, required: true },
    rating: { type: Number, default: null },
    reviewCount: { type: Number, default: null },
    websiteStatus: { type: String, enum: WebsiteStatusEnum.options, required: true },
    evidence: { type: CachedEvidenceSubSchema, required: true },
    searchedIn: { type: String },
    alreadyInLeads: { type: Boolean, required: true, default: false },
  },
  { _id: false },
);

const searchSchema = new Schema<SearchDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    city: { type: String, required: true },
    category: { type: String, required: true },
    radiusKm: { type: Number, required: true },
    websiteStatusFilter: {
      type: String,
      enum: [...WebsiteStatusEnum.options, 'ALL'],
      required: true,
    },
    maxResults: { type: Number, required: true },
    totalFound: { type: Number, required: true, default: 0 },
    withoutWebsiteCount: { type: Number, required: true, default: 0 },
    deduplicatedCount: { type: Number, required: true, default: 0 },
    nextPageToken: { type: String, default: null },
    cachedItems: { type: [CachedDiscoveryItemSubSchema], default: [] },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// Enforce Google Places caching policy TTL automatically
searchSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
searchSchema.index({ userId: 1, workspaceId: 1, createdAt: -1 });

export const SearchModel: Model<SearchDocumentAttrs> = mongoose.modelNames().includes('Search')
  ? mongoose.model<SearchDocumentAttrs>('Search')
  : mongoose.model<SearchDocumentAttrs>('Search', searchSchema);
