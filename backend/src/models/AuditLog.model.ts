import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';

export type AuditActionType =
  | 'lead.status_changed'
  | 'lead.consent_recorded'
  | 'lead.opted_out'
  | 'lead.deleted'
  | 'message.approved'
  | 'message.rejected'
  | 'message.sent'
  | 'campaign.created'
  | 'campaign.paused'
  | 'campaign.resumed'
  | 'campaign.cancelled'
  | 'settings.updated';

export interface AuditLogDocumentAttrs {
  userId: string;
  workspaceId: string;
  action: AuditActionType;
  targetType: 'lead' | 'message' | 'campaign' | 'settings';
  targetId: string;
  summary: string;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: Date;
}

const auditLogSchema = new Schema<AuditLogDocumentAttrs>(
  {
    userId: { type: String, required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    action: { type: String, required: true, index: true },
    targetType: {
      type: String,
      enum: ['lead', 'message', 'campaign', 'settings'],
      required: true,
    },
    targetId: { type: String, required: true, index: true },
    summary: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ userId: 1, workspaceId: 1, createdAt: -1 });

export const AuditLogModel: Model<AuditLogDocumentAttrs> = mongoose
  .modelNames()
  .includes('AuditLog')
  ? mongoose.model<AuditLogDocumentAttrs>('AuditLog')
  : mongoose.model<AuditLogDocumentAttrs>('AuditLog', auditLogSchema);
