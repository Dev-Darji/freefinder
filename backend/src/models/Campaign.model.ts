import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import {
  ApprovalStatusEnum,
  CampaignStatusEnum,
  EligibilityEnum,
  RecipientDeliveryStatusEnum,
} from '@lead-finder/shared';
import type {
  Campaign,
  CampaignActivity,
  CampaignRecipient,
  CampaignStatus,
} from '@lead-finder/shared';

export interface CampaignDocumentAttrs {
  userId: string;
  workspaceId: string;
  name: string;
  description: string;
  status: CampaignStatus;
  scheduledFor: string | null;
  dailyLimit: number;
  sendingWindowStart: string;
  sendingWindowEnd: string;
  timezone: string;
  counts: Campaign['counts'];
  deliveryOverTime: Campaign['deliveryOverTime'];
  recipients: CampaignRecipient[];
  activityLog: CampaignActivity[];
  createdAt: Date;
  updatedAt: Date;
}

const RecipientSubSchema = new Schema<CampaignRecipient>(
  {
    id: { type: String, required: true },
    leadId: { type: String, required: true },
    businessName: { type: String, required: true },
    city: { type: String, required: true },
    category: { type: String, required: true },
    phone: { type: String, default: null },
    eligibility: { type: String, enum: EligibilityEnum.options, required: true },
    ineligibleReason: { type: String, default: null },
    approvalStatus: { type: String, enum: ApprovalStatusEnum.options, required: true },
    deliveryStatus: { type: String, enum: RecipientDeliveryStatusEnum.options, required: true },
    messagePreview: { type: String, required: true },
    sentAt: { type: String, default: null },
    deliveredAt: { type: String, default: null },
    errorReason: { type: String, default: null },
  },
  { _id: false },
);

const ActivitySubSchema = new Schema<CampaignActivity>(
  {
    id: { type: String, required: true },
    campaignId: { type: String, required: true },
    campaignName: { type: String, required: true },
    action: { type: String, required: true },
    detail: { type: String, required: true },
    timestamp: { type: String, required: true },
    type: { type: String, enum: ['info', 'success', 'warning', 'danger'], required: true },
  },
  { _id: false },
);

const DeliveryPointSubSchema = new Schema<Campaign['deliveryOverTime'][number]>(
  {
    date: { type: String, required: true },
    sent: { type: Number, required: true, default: 0 },
    delivered: { type: Number, required: true, default: 0 },
    failed: { type: Number, required: true, default: 0 },
    replied: { type: Number, required: true, default: 0 },
  },
  { _id: false },
);

const campaignSchema = new Schema<CampaignDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    status: {
      type: String,
      enum: CampaignStatusEnum.options,
      required: true,
      default: 'Draft',
      index: true,
    },
    scheduledFor: { type: String, default: null },
    dailyLimit: { type: Number, required: true, default: 25 },
    sendingWindowStart: { type: String, required: true, default: '10:00' },
    sendingWindowEnd: { type: String, required: true, default: '18:00' },
    timezone: { type: String, required: true, default: 'Asia/Kolkata' },
    counts: {
      selected: { type: Number, default: 0 },
      eligible: { type: Number, default: 0 },
      ineligible: { type: Number, default: 0 },
      pendingApproval: { type: Number, default: 0 },
      scheduled: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      delivered: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      replies: { type: Number, default: 0 },
      interested: { type: Number, default: 0 },
      optOuts: { type: Number, default: 0 },
    },
    deliveryOverTime: { type: [DeliveryPointSubSchema], default: [] },
    recipients: { type: [RecipientSubSchema], default: [] },
    activityLog: { type: [ActivitySubSchema], default: [] },
  },
  { timestamps: true },
);

campaignSchema.index({ userId: 1, workspaceId: 1, createdAt: -1 });

export const CampaignModel: Model<CampaignDocumentAttrs> = mongoose
  .modelNames()
  .includes('Campaign')
  ? mongoose.model<CampaignDocumentAttrs>('Campaign')
  : mongoose.model<CampaignDocumentAttrs>('Campaign', campaignSchema);
