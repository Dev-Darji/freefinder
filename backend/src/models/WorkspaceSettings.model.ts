import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import { MessageLanguageEnum, MessageToneEnum } from '@lead-finder/shared';
import type { MessageLanguage, MessageTone } from '@lead-finder/shared';

export interface WorkspaceSettingsDocumentAttrs {
  userId: string;
  workspaceId: string;
  messaging: {
    defaultLanguage: MessageLanguage;
    defaultTone: MessageTone;
    dailySendCap: number;
    sendingWindowStart: string;
    sendingWindowEnd: string;
    timezone: string;
  };
  campaignPreferences: {
    requireManualApproval: boolean;
    pauseOnHighFailureRate: boolean;
    failureThresholdPercent: number;
    excludePreviouslyContactedDays: number;
  };
  account: {
    fullName: string;
    email: string;
    businessBrandName: string;
    portfolioUrl: string;
    workspaceName: string;
  };
  whatsappConfig: {
    phoneNumberId: string;
    businessAccountId: string;
    webhookUrl: string;
    webhookVerified: boolean;
    approvedTemplatesSynced: boolean;
  };
  encryptedSecrets: {
    geminiApiKeyEnc: string | null;
    geminiKeyLast4: string | null;
    placesApiKeyEnc: string | null;
    placesKeyLast4: string | null;
    whatsappAccessTokenEnc: string | null;
    whatsappTokenLast4: string | null;
    whatsappAppSecretEnc: string | null;
    whatsappVerifyTokenEnc: string | null;
    whatsappVerifyLast4: string | null;
  };
  createdAt: Date;
  updatedAt: Date;
}

const workspaceSettingsSchema = new Schema<WorkspaceSettingsDocumentAttrs>(
  {
    userId: { type: String, required: true },
    workspaceId: { type: String, required: true },
    messaging: {
      defaultLanguage: { type: String, enum: MessageLanguageEnum.options, default: 'English' },
      defaultTone: { type: String, enum: MessageToneEnum.options, default: 'Friendly' },
      dailySendCap: { type: Number, default: 35 },
      sendingWindowStart: { type: String, default: '10:00' },
      sendingWindowEnd: { type: String, default: '18:00' },
      timezone: { type: String, default: 'Asia/Kolkata' },
    },
    campaignPreferences: {
      requireManualApproval: { type: Boolean, default: true },
      pauseOnHighFailureRate: { type: Boolean, default: true },
      failureThresholdPercent: { type: Number, default: 15 },
      excludePreviouslyContactedDays: { type: Number, default: 60 },
    },
    account: {
      fullName: { type: String, default: 'Dev Darji' },
      email: { type: String, default: 'owner@example.com' },
      businessBrandName: { type: String, default: 'CraftWeb Studio' },
      portfolioUrl: { type: String, default: '' },
      workspaceName: { type: String, default: 'Personal Lead Workspace' },
    },
    whatsappConfig: {
      phoneNumberId: { type: String, default: '' },
      businessAccountId: { type: String, default: '' },
      webhookUrl: { type: String, default: '' },
      webhookVerified: { type: Boolean, default: false },
      approvedTemplatesSynced: { type: Boolean, default: false },
    },
    encryptedSecrets: {
      geminiApiKeyEnc: { type: String, default: null },
      geminiKeyLast4: { type: String, default: null },
      placesApiKeyEnc: { type: String, default: null },
      placesKeyLast4: { type: String, default: null },
      whatsappAccessTokenEnc: { type: String, default: null },
      whatsappTokenLast4: { type: String, default: null },
      whatsappAppSecretEnc: { type: String, default: null },
      whatsappVerifyTokenEnc: { type: String, default: null },
      whatsappVerifyLast4: { type: String, default: null },
    },
  },
  { timestamps: true },
);

workspaceSettingsSchema.index({ userId: 1, workspaceId: 1 }, { unique: true });

export const WorkspaceSettingsModel: Model<WorkspaceSettingsDocumentAttrs> = mongoose
  .modelNames()
  .includes('WorkspaceSettings')
  ? mongoose.model<WorkspaceSettingsDocumentAttrs>('WorkspaceSettings')
  : mongoose.model<WorkspaceSettingsDocumentAttrs>('WorkspaceSettings', workspaceSettingsSchema);
