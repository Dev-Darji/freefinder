import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import { ConsentBasisEnum } from '@lead-finder/shared';
import type { ConsentBasis } from '@lead-finder/shared';

export interface ConsentLedgerDocumentAttrs {
  userId: string;
  workspaceId: string;
  leadId: string;
  normalizedPhone: string | null;
  action: 'opt_in' | 'opt_out';
  basis: ConsentBasis;
  note: string;
  recordedBy: string;
  createdAt: Date;
}

const consentSchema = new Schema<ConsentLedgerDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    leadId: { type: String, required: true, index: true },
    normalizedPhone: { type: String, default: null, index: true },
    action: { type: String, enum: ['opt_in', 'opt_out'], required: true, index: true },
    basis: { type: String, enum: ConsentBasisEnum.options, required: true },
    note: { type: String, required: true },
    recordedBy: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

consentSchema.index({ userId: 1, workspaceId: 1, normalizedPhone: 1, createdAt: -1 });

export const ConsentModel: Model<ConsentLedgerDocumentAttrs> = mongoose
  .modelNames()
  .includes('Consent')
  ? mongoose.model<ConsentLedgerDocumentAttrs>('Consent')
  : mongoose.model<ConsentLedgerDocumentAttrs>('Consent', consentSchema);
