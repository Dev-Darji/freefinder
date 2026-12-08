import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';

export interface LeadListDocumentAttrs {
  userId: string;
  workspaceId: string;
  name: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const leadListSchema = new Schema<LeadListDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
  },
  { timestamps: true },
);

leadListSchema.index({ userId: 1, workspaceId: 1, name: 1 }, { unique: true });

export const LeadListModel: Model<LeadListDocumentAttrs> = mongoose
  .modelNames()
  .includes('LeadList')
  ? mongoose.model<LeadListDocumentAttrs>('LeadList')
  : mongoose.model<LeadListDocumentAttrs>('LeadList', leadListSchema);
