import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';

export interface WebhookEventDocumentAttrs {
  eventId: string;
  provider: 'whatsapp';
  payloadHash: string;
  processedAt: Date;
}

const webhookEventSchema = new Schema<WebhookEventDocumentAttrs>(
  {
    eventId: { type: String, required: true, unique: true },
    provider: { type: String, enum: ['whatsapp'], required: true },
    payloadHash: { type: String, required: true },
    processedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false },
);

export const WebhookEventModel: Model<WebhookEventDocumentAttrs> = mongoose
  .modelNames()
  .includes('WebhookEvent')
  ? mongoose.model<WebhookEventDocumentAttrs>('WebhookEvent')
  : mongoose.model<WebhookEventDocumentAttrs>('WebhookEvent', webhookEventSchema);
