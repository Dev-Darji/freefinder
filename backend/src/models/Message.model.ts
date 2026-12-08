import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import {
  ApprovalStatusEnum,
  MessageLanguageEnum,
  MessageSourceEnum,
  MessageToneEnum,
} from '@lead-finder/shared';
import type {
  ApprovalStatus,
  MessageLanguage,
  MessageSource,
  MessageTone,
} from '@lead-finder/shared';

export interface MessageDocumentAttrs {
  userId: string;
  workspaceId: string;
  leadId: string;
  cacheKey: string;
  language: MessageLanguage;
  tone: MessageTone;
  source: MessageSource;
  approvalStatus: ApprovalStatus;
  body: string;
  suggestedFeatures: string[];
  templateId: string | null;
  approvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const messageSchema = new Schema<MessageDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    leadId: { type: String, required: true, index: true },
    cacheKey: { type: String, required: true, index: true },
    language: { type: String, enum: MessageLanguageEnum.options, required: true },
    tone: { type: String, enum: MessageToneEnum.options, required: true },
    source: { type: String, enum: MessageSourceEnum.options, required: true },
    approvalStatus: {
      type: String,
      enum: ApprovalStatusEnum.options,
      required: true,
      default: 'awaiting_approval',
      index: true,
    },
    body: { type: String, required: true },
    suggestedFeatures: { type: [String], default: [] },
    templateId: { type: String, default: null },
    approvedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

messageSchema.index({ userId: 1, workspaceId: 1, cacheKey: 1 });

export const MessageModel: Model<MessageDocumentAttrs> = mongoose.modelNames().includes('Message')
  ? mongoose.model<MessageDocumentAttrs>('Message')
  : mongoose.model<MessageDocumentAttrs>('Message', messageSchema);
