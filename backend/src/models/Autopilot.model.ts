import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { AutopilotRequest } from '@lead-finder/shared';

/** How far one location + category has been searched, so the next run continues there. */
export interface AutopilotProgressAttrs {
  userId: string;
  workspaceId: string;
  location: string;
  category: string;
  nextStep: number;
  /** Set once every search for this location was made. */
  finishedAt: Date | null;
}

const progressSchema = new Schema<AutopilotProgressAttrs>({
  userId: { type: String, required: true },
  workspaceId: { type: String, required: true },
  location: { type: String, required: true },
  category: { type: String, required: true },
  nextStep: { type: Number, required: true, default: 0 },
  finishedAt: { type: Date, default: null },
});
progressSchema.index({ userId: 1, workspaceId: 1, location: 1, category: 1 }, { unique: true });

/** The daily run of one workspace. */
export interface AutopilotPlanAttrs extends AutopilotRequest {
  userId: string;
  workspaceId: string;
  enabled: boolean;
  hour: number;
  /** India date (YYYY-MM-DD) of the last run; also the claim that stops a second run. */
  lastRunDate: string;
  failuresToday: number;
  lastRunAt: Date | null;
  lastMessagesReady: number | null;
  lastError: string | null;
}

const planSchema = new Schema<AutopilotPlanAttrs>({
  userId: { type: String, required: true },
  workspaceId: { type: String, required: true },
  enabled: { type: Boolean, required: true },
  hour: { type: Number, required: true },
  city: { type: String, required: true },
  category: { type: String, required: true },
  target: { type: Number, required: true },
  language: { type: String, required: true },
  tone: { type: String, required: true },
  otherCities: { type: Boolean, required: true },
  lastRunDate: { type: String, default: '' },
  failuresToday: { type: Number, default: 0 },
  lastRunAt: { type: Date, default: null },
  lastMessagesReady: { type: Number, default: null },
  lastError: { type: String, default: null },
});
planSchema.index({ userId: 1, workspaceId: 1 }, { unique: true });

export const AutopilotProgressModel: Model<AutopilotProgressAttrs> = mongoose
  .modelNames()
  .includes('AutopilotProgress')
  ? mongoose.model<AutopilotProgressAttrs>('AutopilotProgress')
  : mongoose.model<AutopilotProgressAttrs>('AutopilotProgress', progressSchema);

export const AutopilotPlanModel: Model<AutopilotPlanAttrs> = mongoose
  .modelNames()
  .includes('AutopilotPlan')
  ? mongoose.model<AutopilotPlanAttrs>('AutopilotPlan')
  : mongoose.model<AutopilotPlanAttrs>('AutopilotPlan', planSchema);
