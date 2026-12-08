import mongoose, { Schema } from 'mongoose';
import type { HydratedDocument, Model } from 'mongoose';

export type ApiProviderName = 'places' | 'gemini' | 'whatsapp';

export interface ApiUsageDocumentAttrs {
  userId: string;
  workspaceId: string;
  provider: ApiProviderName;
  operation: string;
  requestCount: number;
  dateKey: string;
  monthKey: string;
  status: 'success' | 'error';
  errorCode?: string;
  createdAt: Date;
}

export type ApiUsageDocument = HydratedDocument<ApiUsageDocumentAttrs>;

const apiUsageSchema = new Schema<ApiUsageDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    provider: {
      type: String,
      enum: ['places', 'gemini', 'whatsapp'],
      required: true,
      index: true,
    },
    operation: { type: String, required: true },
    requestCount: { type: Number, required: true, min: 1, default: 1 },
    dateKey: { type: String, required: true, index: true },
    monthKey: { type: String, required: true, index: true },
    status: { type: String, enum: ['success', 'error'], required: true },
    errorCode: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

apiUsageSchema.index({ userId: 1, workspaceId: 1, provider: 1, dateKey: 1 });
apiUsageSchema.index({ userId: 1, workspaceId: 1, provider: 1, monthKey: 1 });

export const ApiUsageModel: Model<ApiUsageDocumentAttrs> = mongoose
  .modelNames()
  .includes('ApiUsage')
  ? mongoose.model<ApiUsageDocumentAttrs>('ApiUsage')
  : mongoose.model<ApiUsageDocumentAttrs>('ApiUsage', apiUsageSchema);
