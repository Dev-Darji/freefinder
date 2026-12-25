import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';

/** A business the user removed. Searches and autopilot skip it from then on. */
export interface RejectedBusinessAttrs {
  userId: string;
  workspaceId: string;
  placeId: string;
  normalizedPhone: string | null;
  normalizedName: string;
}

const rejectedBusinessSchema = new Schema<RejectedBusinessAttrs>(
  {
    userId: { type: String, required: true },
    workspaceId: { type: String, required: true },
    placeId: { type: String, required: true },
    normalizedPhone: { type: String, default: null },
    normalizedName: { type: String, default: '' },
  },
  { timestamps: true },
);
rejectedBusinessSchema.index({ userId: 1, workspaceId: 1, placeId: 1 }, { unique: true });

export const RejectedBusinessModel: Model<RejectedBusinessAttrs> = mongoose
  .modelNames()
  .includes('RejectedBusiness')
  ? mongoose.model<RejectedBusinessAttrs>('RejectedBusiness')
  : mongoose.model<RejectedBusinessAttrs>('RejectedBusiness', rejectedBusinessSchema);
