import mongoose, { Schema } from 'mongoose';
import type { HydratedDocument, Model } from 'mongoose';
import {
  ConsentBasisEnum,
  EligibilityEnum,
  LeadStatusEnum,
  MessageLanguageEnum,
  RecipientDeliveryStatusEnum,
  WebsiteStatusEnum,
} from '@lead-finder/shared';
import type {
  ConsentBasis,
  ConsentRecord,
  Eligibility,
  LeadStatus,
  MessageHistoryEntry,
  StatusHistoryEntry,
  WebsiteEvidence,
  WebsiteStatus,
} from '@lead-finder/shared';

export interface LeadDocumentAttrs {
  userId: string;
  workspaceId: string;
  placeId: string;
  name: string;
  normalizedName: string;
  category: string;
  address: string;
  city: string;
  /** The searched location that found it; null on leads saved before this was kept. */
  searchedIn: string | null;
  phone: string | null;
  normalizedPhone: string | null;
  officialWebsite: string | null;
  mapLink: string;
  rating: number | null;
  websiteStatus: WebsiteStatus;
  websiteEvidence: WebsiteEvidence;
  eligibility: Eligibility;
  consentBasis: ConsentBasis;
  consentHistory: ConsentRecord[];
  leadStatus: LeadStatus;
  statusHistory: StatusHistoryEntry[];
  messageHistory: MessageHistoryEntry[];
  listIds: string[];
  notes: string;
  lastContactedAt: string | null;
  providerSyncedAt: Date;
  providerDataExpiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type LeadDocument = HydratedDocument<LeadDocumentAttrs>;

const WebsiteEvidenceSubSchema = new Schema<WebsiteEvidence>(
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

const ConsentRecordSubSchema = new Schema<ConsentRecord>(
  {
    id: { type: String, required: true },
    basis: { type: String, enum: ConsentBasisEnum.options, required: true },
    recordedAt: { type: String, required: true },
    recordedBy: { type: String, required: true },
    note: { type: String, required: true },
    action: { type: String, enum: ['opt_in', 'opt_out', 'checked'], required: true },
  },
  { _id: false },
);

const StatusHistorySubSchema = new Schema<StatusHistoryEntry>(
  {
    id: { type: String, required: true },
    fromStatus: { type: String, enum: LeadStatusEnum.options, default: null },
    toStatus: { type: String, enum: LeadStatusEnum.options, required: true },
    changedAt: { type: String, required: true },
    changedBy: { type: String, required: true },
    note: { type: String },
  },
  { _id: false },
);

const MessageHistorySubSchema = new Schema<MessageHistoryEntry>(
  {
    id: { type: String, required: true },
    campaignId: { type: String, default: null },
    campaignName: { type: String, default: null },
    body: { type: String, required: true },
    language: { type: String, enum: MessageLanguageEnum.options, required: true },
    direction: { type: String, enum: ['outbound', 'inbound'], required: true },
    deliveryStatus: { type: String, enum: RecipientDeliveryStatusEnum.options, required: true },
    timestamp: { type: String, required: true },
    errorReason: { type: String },
  },
  { _id: false },
);

const leadSchema = new Schema<LeadDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    placeId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, index: true },
    category: { type: String, required: true, index: true },
    address: { type: String, required: true },
    city: { type: String, required: true, index: true },
    searchedIn: { type: String, default: null },
    phone: { type: String, default: null },
    normalizedPhone: { type: String, default: null, index: true },
    officialWebsite: { type: String, default: null },
    mapLink: { type: String, required: true },
    rating: { type: Number, default: null },
    websiteStatus: {
      type: String,
      enum: WebsiteStatusEnum.options,
      required: true,
      index: true,
    },
    websiteEvidence: { type: WebsiteEvidenceSubSchema, required: true },
    eligibility: {
      type: String,
      enum: EligibilityEnum.options,
      required: true,
      index: true,
    },
    consentBasis: {
      type: String,
      enum: ConsentBasisEnum.options,
      required: true,
      default: 'none',
    },
    consentHistory: { type: [ConsentRecordSubSchema], default: [] },
    leadStatus: {
      type: String,
      enum: LeadStatusEnum.options,
      required: true,
      default: 'New',
      index: true,
    },
    statusHistory: { type: [StatusHistorySubSchema], default: [] },
    messageHistory: { type: [MessageHistorySubSchema], default: [] },
    listIds: { type: [String], default: [], index: true },
    notes: { type: String, default: '' },
    lastContactedAt: { type: String, default: null },
    providerSyncedAt: { type: Date, required: true },
    providerDataExpiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

leadSchema.index({ userId: 1, workspaceId: 1, placeId: 1 }, { unique: true });
leadSchema.index({ userId: 1, workspaceId: 1, normalizedPhone: 1, normalizedName: 1 });
leadSchema.index({ userId: 1, workspaceId: 1, city: 1, category: 1, leadStatus: 1 });
// Default My Leads listing sorts by most recently updated; avoids an in-memory sort.
leadSchema.index({ userId: 1, workspaceId: 1, updatedAt: -1 });
// Saved-list filter and per-list counts.
leadSchema.index({ userId: 1, workspaceId: 1, listIds: 1 });

export const LeadModel: Model<LeadDocumentAttrs> = mongoose.modelNames().includes('Lead')
  ? mongoose.model<LeadDocumentAttrs>('Lead')
  : mongoose.model<LeadDocumentAttrs>('Lead', leadSchema);
