import { z } from 'zod';

export const LeadStatusEnum = z.enum([
  'New',
  'Verified',
  'Selected',
  'Message Generated',
  'Awaiting Approval',
  'Eligible for Outreach',
  'Contacted',
  'Replied',
  'Interested',
  'Not Interested',
  'Converted',
  'Opted Out',
]);
export type LeadStatus = z.infer<typeof LeadStatusEnum>;

export const LeadStatusValues = LeadStatusEnum.options;

export const WebsiteStatusEnum = z.enum([
  'NO_WEBSITE_DETECTED',
  'WEBSITE_AVAILABLE',
  'POSSIBLY_BROKEN',
  'INCONCLUSIVE',
]);
export type WebsiteStatus = z.infer<typeof WebsiteStatusEnum>;

export const WebsiteStatusValues = WebsiteStatusEnum.options;

export const EligibilityEnum = z.enum(['ELIGIBLE', 'NEEDS_CONSENT', 'OPTED_OUT', 'NO_PHONE']);
export type Eligibility = z.infer<typeof EligibilityEnum>;

export const EligibilityValues = EligibilityEnum.options;

export const CampaignStatusEnum = z.enum([
  'Draft',
  'Scheduled',
  'Running',
  'Paused',
  'Completed',
  'Cancelled',
  'Failed',
]);
export type CampaignStatus = z.infer<typeof CampaignStatusEnum>;

export const CampaignStatusValues = CampaignStatusEnum.options;

export const MessageLanguageEnum = z.enum(['English', 'Hindi', 'Gujarati']);
export type MessageLanguage = z.infer<typeof MessageLanguageEnum>;

export const MessageToneEnum = z.enum(['Friendly', 'Professional']);
export type MessageTone = z.infer<typeof MessageToneEnum>;

export const MessageSourceEnum = z.enum(['ai', 'template']);
export type MessageSource = z.infer<typeof MessageSourceEnum>;

export const ApprovalStatusEnum = z.enum([
  'pending_generation',
  'draft',
  'awaiting_approval',
  'approved',
  'rejected',
  'failed',
]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusEnum>;

export const RecipientDeliveryStatusEnum = z.enum([
  'pending',
  'scheduled',
  'sent',
  'delivered',
  'read',
  'failed',
  'replied',
  'opted_out',
]);
export type RecipientDeliveryStatus = z.infer<typeof RecipientDeliveryStatusEnum>;

export const MessageStatusEnum = RecipientDeliveryStatusEnum;
export type MessageStatus = RecipientDeliveryStatus;
export const MessageStatusValues = MessageStatusEnum.options;

export const ConsentBasisEnum = z.enum([
  'inbound_message',
  'inbound_enquiry',
  'signed_form',
  'verbal_recorded',
  'none',
]);
export type ConsentBasis = z.infer<typeof ConsentBasisEnum>;

export const IntegrationConnectionStatusEnum = z.enum(['connected', 'not_connected', 'error']);
export type IntegrationConnectionStatus = z.infer<typeof IntegrationConnectionStatusEnum>;
