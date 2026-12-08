import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import { MessageLanguageEnum, MessageToneEnum } from '@lead-finder/shared';
import type { MessageLanguage, MessageTone } from '@lead-finder/shared';

export interface TemplateDocumentAttrs {
  userId: string;
  workspaceId: string;
  name: string;
  category: string;
  language: MessageLanguage;
  tone: MessageTone;
  body: string;
  isDefault: boolean;
  whatsappTemplateName: string | null;
  whatsappTemplateApproved: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const templateSchema = new Schema<TemplateDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    category: { type: String, required: true, index: true },
    language: { type: String, enum: MessageLanguageEnum.options, required: true, index: true },
    tone: { type: String, enum: MessageToneEnum.options, required: true },
    body: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
    whatsappTemplateName: { type: String, default: null },
    whatsappTemplateApproved: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const TemplateModel: Model<TemplateDocumentAttrs> = mongoose
  .modelNames()
  .includes('Template')
  ? mongoose.model<TemplateDocumentAttrs>('Template')
  : mongoose.model<TemplateDocumentAttrs>('Template', templateSchema);
