import { z } from 'zod';
import {
  ApprovalStatusEnum,
  CampaignStatusEnum,
  ConsentBasisEnum,
  EligibilityEnum,
  IntegrationConnectionStatusEnum,
  LeadStatusEnum,
  MessageLanguageEnum,
  MessageSourceEnum,
  MessageToneEnum,
  RecipientDeliveryStatusEnum,
  WebsiteStatusEnum,
} from './enums.js';
import { BULK_LEAD_ACTION_CHUNK } from './constants.js';

export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.string().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export function createApiResponseSchema<T extends z.ZodType>(
  dataSchema: T,
): z.ZodType<ApiResponse<z.infer<T>>> {
  return z.object({
    success: z.boolean(),
    data: dataSchema.nullable(),
    error: ApiErrorSchema.nullable(),
  }) as unknown as z.ZodType<ApiResponse<z.infer<T>>>;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: ApiError | null;
}

export const WebsiteEvidenceSchema = z.object({
  checkedUrl: z.string().nullable(),
  normalisedDomain: z.string().nullable(),
  httpStatus: z.number().int().nullable(),
  reason: z.string(),
  denylistMatched: z.boolean(),
  checkedAt: z.string(),
  sourcesChecked: z.array(z.string()),
});
export type WebsiteEvidence = z.infer<typeof WebsiteEvidenceSchema>;

export const ConsentRecordSchema = z.object({
  id: z.string(),
  basis: ConsentBasisEnum,
  recordedAt: z.string(),
  recordedBy: z.string(),
  note: z.string(),
  action: z.enum(['opt_in', 'opt_out', 'checked']),
});
export type ConsentRecord = z.infer<typeof ConsentRecordSchema>;

export const StatusHistoryEntrySchema = z.object({
  id: z.string(),
  fromStatus: LeadStatusEnum.nullable(),
  toStatus: LeadStatusEnum,
  changedAt: z.string(),
  changedBy: z.string(),
  note: z.string().optional(),
});
export type StatusHistoryEntry = z.infer<typeof StatusHistoryEntrySchema>;

export const MessageHistoryEntrySchema = z.object({
  id: z.string(),
  campaignId: z.string().nullable(),
  campaignName: z.string().nullable(),
  body: z.string(),
  language: MessageLanguageEnum,
  direction: z.enum(['outbound', 'inbound']),
  deliveryStatus: RecipientDeliveryStatusEnum,
  timestamp: z.string(),
  errorReason: z.string().optional(),
});
export type MessageHistoryEntry = z.infer<typeof MessageHistoryEntrySchema>;

export const BusinessDiscoveryItemSchema = z.object({
  id: z.string(),
  placeId: z.string(),
  name: z.string(),
  category: z.string(),
  address: z.string(),
  city: z.string(),
  /** The location that was searched; `city` comes from the address and can differ. */
  searchedIn: z.string().max(120).optional(),
  phone: z.string().nullable(),
  officialWebsite: z.string().nullable(),
  mapLink: z.string(),
  rating: z.number().min(0).max(5).nullable(),
  reviewCount: z.number().int().nonnegative().nullable(),
  websiteStatus: WebsiteStatusEnum,
  evidence: WebsiteEvidenceSchema,
  alreadyInLeads: z.boolean(),
});
export type BusinessDiscoveryItem = z.infer<typeof BusinessDiscoveryItemSchema>;

export const DiscoveryFiltersSchema = z.object({
  city: z.string().trim().min(1, 'Please select or enter a city').max(120),
  category: z.string().trim().min(1).max(80),
  radiusKm: z.number().min(1).max(25),
  websiteStatus: z.union([WebsiteStatusEnum, z.literal('ALL')]),
  maxResults: z.union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)]),
});
export type DiscoveryFilters = z.infer<typeof DiscoveryFiltersSchema>;

export const DiscoverySearchRequestSchema = DiscoveryFiltersSchema.extend({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(12),
});
export type DiscoverySearchRequest = z.infer<typeof DiscoverySearchRequestSchema>;

export const DiscoverySearchResponseSchema = z.object({
  searchId: z.string(),
  items: z.array(BusinessDiscoveryItemSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  totalFound: z.number().int().nonnegative(),
  hasMore: z.boolean(),
  nextPageToken: z.string().nullable(),
  deduplicatedCount: z.number().int().nonnegative(),
  estimatedApiRequests: z.number().int().nonnegative(),
  quotaUsedToday: z.number().int().nonnegative(),
  quotaLimitDaily: z.number().int().positive(),
});
export type DiscoverySearchResponse = z.infer<typeof DiscoverySearchResponseSchema>;

export const SaveDiscoveredLeadsRequestSchema = z.object({
  items: z.array(BusinessDiscoveryItemSchema).min(1).max(100),
  listId: z.string().optional(),
});
export type SaveDiscoveredLeadsRequest = z.infer<typeof SaveDiscoveredLeadsRequestSchema>;

export const SaveDiscoveredLeadsResponseSchema = z.object({
  savedCount: z.number().int().nonnegative(),
  skippedDuplicates: z.number().int().nonnegative(),
  savedPlaceIds: z.array(z.string()),
});
export type SaveDiscoveredLeadsResponse = z.infer<typeof SaveDiscoveredLeadsResponseSchema>;

export const RejectBusinessesRequestSchema = z.object({
  items: z
    .array(BusinessDiscoveryItemSchema.pick({ placeId: true, name: true, phone: true }))
    .min(1)
    .max(100),
});
export type RejectBusinessesRequest = z.infer<typeof RejectBusinessesRequestSchema>;

export const UndoRejectRequestSchema = z.object({
  placeIds: z.array(z.string().min(1)).min(1).max(100),
});
export type UndoRejectRequest = z.infer<typeof UndoRejectRequestSchema>;

export const RejectCountSchema = z.object({ count: z.number().int().nonnegative() });
export type RejectCount = z.infer<typeof RejectCountSchema>;

export const DiscoveryQuotaSchema = z.object({
  provider: z.enum(['places', 'openstreetmap']),
  usedToday: z.number().int().nonnegative(),
  dailyLimit: z.number().int().positive(),
  usedThisMonth: z.number().int().nonnegative(),
  configured: z.boolean(),
});
export type DiscoveryQuota = z.infer<typeof DiscoveryQuotaSchema>;

export const AuthUserSchema = z.object({
  userId: z.string(),
  workspaceId: z.string(),
  email: z.email(),
  name: z.string(),
  role: z.enum(['owner', 'member']),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const AuthLoginRequestSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
export type AuthLoginRequest = z.infer<typeof AuthLoginRequestSchema>;

export const AuthTokenPairSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresInSeconds: z.number().int().positive(),
});
export type AuthTokenPair = z.infer<typeof AuthTokenPairSchema>;

export const AuthSessionResponseSchema = z.object({
  user: AuthUserSchema,
  tokens: AuthTokenPairSchema,
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const AuthRefreshRequestSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});
export type AuthRefreshRequest = z.infer<typeof AuthRefreshRequestSchema>;

export const VerifyWebsiteRequestSchema = z.object({
  url: z.string().nullable().optional(),
  leadId: z.string().optional(),
});
export type VerifyWebsiteRequest = z.infer<typeof VerifyWebsiteRequestSchema>;

export const VerifyWebsiteResponseSchema = z.object({
  websiteStatus: WebsiteStatusEnum,
  officialWebsite: z.string().nullable(),
  evidence: WebsiteEvidenceSchema,
});
export type VerifyWebsiteResponse = z.infer<typeof VerifyWebsiteResponseSchema>;

export const LeadSchema = z.object({
  id: z.string(),
  userId: z.string(),
  workspaceId: z.string(),
  placeId: z.string(),
  name: z.string(),
  category: z.string(),
  address: z.string(),
  city: z.string(),
  phone: z.string().nullable(),
  officialWebsite: z.string().nullable(),
  mapLink: z.string(),
  rating: z.number().min(0).max(5).nullable(),
  websiteStatus: WebsiteStatusEnum,
  websiteEvidence: WebsiteEvidenceSchema,
  eligibility: EligibilityEnum,
  consentBasis: ConsentBasisEnum,
  consentHistory: z.array(ConsentRecordSchema),
  leadStatus: LeadStatusEnum,
  statusHistory: z.array(StatusHistoryEntrySchema),
  messageHistory: z.array(MessageHistoryEntrySchema),
  listIds: z.array(z.string()),
  notes: z.string(),
  lastContactedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Lead = z.infer<typeof LeadSchema>;

export const SavedLeadListSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  leadCount: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type SavedLeadList = z.infer<typeof SavedLeadListSchema>;

export const MessageDraftSchema = z.object({
  id: z.string(),
  leadId: z.string(),
  businessName: z.string(),
  /** The lead's phone as listed, used to open a WhatsApp chat; null when unknown. */
  phone: z.string().nullable(),
  category: z.string(),
  city: z.string(),
  suggestedFeatures: z.array(z.string()),
  language: MessageLanguageEnum,
  tone: MessageToneEnum,
  source: MessageSourceEnum,
  approvalStatus: ApprovalStatusEnum,
  body: z.string(),
  templateId: z.string().nullable(),
  generatedAt: z.string(),
  approvedAt: z.string().nullable(),
  errorReason: z.string().nullable(),
  /** Set in the studio dataset only. */
  leadStatus: LeadStatusEnum.optional(),
  lastContactedAt: z.string().nullable().optional(),
  leadCreatedAt: z.string().optional(),
  /** The searched location the lead was found with. */
  location: z.string().optional(),
  /** True while the draft still follows the common message. */
  usesCommonMessage: z.boolean().optional(),
});
export type MessageDraft = z.infer<typeof MessageDraftSchema>;

export const MarkDraftSentRequestSchema = z.object({
  /** The exact text handed to WhatsApp, after variables were filled in. */
  body: z.string().trim().min(1).max(4096),
});
export type MarkDraftSentRequest = z.infer<typeof MarkDraftSentRequestSchema>;

export const MarkDraftSentResponseSchema = z.object({
  leadId: z.string(),
  leadStatus: LeadStatusEnum,
  lastContactedAt: z.string(),
});
export type MarkDraftSentResponse = z.infer<typeof MarkDraftSentResponseSchema>;

export const MessageTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  language: MessageLanguageEnum,
  tone: MessageToneEnum,
  body: z.string(),
  isDefault: z.boolean(),
  whatsappTemplateName: z.string().nullable(),
  whatsappTemplateApproved: z.boolean(),
  updatedAt: z.string(),
});
export type MessageTemplate = z.infer<typeof MessageTemplateSchema>;

export const CampaignRecipientSchema = z.object({
  id: z.string(),
  leadId: z.string(),
  businessName: z.string(),
  city: z.string(),
  category: z.string(),
  phone: z.string().nullable(),
  eligibility: EligibilityEnum,
  ineligibleReason: z.string().nullable(),
  approvalStatus: ApprovalStatusEnum,
  deliveryStatus: RecipientDeliveryStatusEnum,
  messagePreview: z.string(),
  sentAt: z.string().nullable(),
  deliveredAt: z.string().nullable(),
  errorReason: z.string().nullable(),
});
export type CampaignRecipient = z.infer<typeof CampaignRecipientSchema>;

export const CampaignActivitySchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  campaignName: z.string(),
  action: z.string(),
  detail: z.string(),
  timestamp: z.string(),
  type: z.enum(['info', 'success', 'warning', 'danger']),
});
export type CampaignActivity = z.infer<typeof CampaignActivitySchema>;

export const CampaignSchema = z.object({
  id: z.string(),
  userId: z.string(),
  workspaceId: z.string(),
  name: z.string().min(2),
  description: z.string(),
  status: CampaignStatusEnum,
  createdAt: z.string(),
  scheduledFor: z.string().nullable(),
  dailyLimit: z.number().int().positive(),
  sendingWindowStart: z.string(),
  sendingWindowEnd: z.string(),
  timezone: z.string(),
  counts: z.object({
    selected: z.number().int().nonnegative(),
    eligible: z.number().int().nonnegative(),
    ineligible: z.number().int().nonnegative(),
    pendingApproval: z.number().int().nonnegative(),
    scheduled: z.number().int().nonnegative(),
    sent: z.number().int().nonnegative(),
    delivered: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    replies: z.number().int().nonnegative(),
    interested: z.number().int().nonnegative(),
    optOuts: z.number().int().nonnegative(),
  }),
  deliveryOverTime: z.array(
    z.object({
      date: z.string(),
      sent: z.number().int().nonnegative(),
      delivered: z.number().int().nonnegative(),
      failed: z.number().int().nonnegative(),
      replied: z.number().int().nonnegative(),
    }),
  ),
  recipients: z.array(CampaignRecipientSchema),
  activityLog: z.array(CampaignActivitySchema),
});
export type Campaign = z.infer<typeof CampaignSchema>;

export const CampaignWizardSchema = z.object({
  name: z.string().min(3, 'Campaign name must be at least 3 characters'),
  description: z.string().max(300, 'Keep description under 300 characters'),
  sourceListId: z.string().nullable(),
  selectedLeadIds: z.array(z.string()).min(1, 'Select at least one lead'),
  sendMode: z.enum(['now', 'later']),
  scheduledFor: z.string().nullable(),
  dailyLimit: z.number().int().min(1).max(250),
  sendingWindowStart: z.string(),
  sendingWindowEnd: z.string(),
  timezone: z.string(),
  confirmConsent: z.boolean().refine((val) => val, {
    error: 'You must confirm these contacts have valid consent before launching',
  }),
});
export type CampaignWizardInput = z.infer<typeof CampaignWizardSchema>;

export const RecentSearchSchema = z.object({
  id: z.string(),
  city: z.string(),
  category: z.string(),
  radiusKm: z.number(),
  resultCount: z.number().int().nonnegative(),
  withoutWebsiteCount: z.number().int().nonnegative(),
  searchedAt: z.string(),
});
export type RecentSearch = z.infer<typeof RecentSearchSchema>;

export const DashboardSummarySchema = z.object({
  stats: z.object({
    discovered: z.number().int().nonnegative(),
    withoutWebsites: z.number().int().nonnegative(),
    withWebsites: z.number().int().nonnegative(),
    verified: z.number().int().nonnegative(),
    selected: z.number().int().nonnegative(),
    messagesGenerated: z.number().int().nonnegative(),
    messagesSent: z.number().int().nonnegative(),
    interested: z.number().int().nonnegative(),
    converted: z.number().int().nonnegative(),
  }),
  funnel: z.array(
    z.object({
      stage: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
  statusSummary: z.array(
    z.object({
      status: LeadStatusEnum,
      count: z.number().int().nonnegative(),
    }),
  ),
  recentSearches: z.array(RecentSearchSchema),
  campaignActivity: z.array(CampaignActivitySchema),
  awaitingApprovalCount: z.number().int().nonnegative(),
});
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;

export const AnalyticsOverviewSchema = z.object({
  byCity: z.array(
    z.object({
      city: z.string(),
      total: z.number().int().nonnegative(),
      withoutWebsite: z.number().int().nonnegative(),
    }),
  ),
  byCategory: z.array(
    z.object({
      category: z.string(),
      total: z.number().int().nonnegative(),
      withoutWebsite: z.number().int().nonnegative(),
    }),
  ),
  websiteStatusSplit: z.array(
    z.object({
      status: WebsiteStatusEnum,
      count: z.number().int().nonnegative(),
    }),
  ),
  campaignPerformance: z.array(
    z.object({
      campaignName: z.string(),
      sent: z.number().int().nonnegative(),
      delivered: z.number().int().nonnegative(),
      replied: z.number().int().nonnegative(),
      interested: z.number().int().nonnegative(),
    }),
  ),
  ratesOverTime: z.array(
    z.object({
      date: z.string(),
      deliveryRate: z.number(),
      responseRate: z.number(),
      prevDeliveryRate: z.number().optional(),
      prevResponseRate: z.number().optional(),
    }),
  ),
  conversionFunnel: z.array(
    z.object({
      stage: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
});
export type AnalyticsOverview = z.infer<typeof AnalyticsOverviewSchema>;

export const IntegrationConfigItemSchema = z.object({
  provider: z.enum(['gemini', 'places', 'whatsapp']),
  label: z.string(),
  description: z.string(),
  status: IntegrationConnectionStatusEnum,
  maskedKeyLast4: z.string().nullable(),
  quotaUsed: z.number().int().nonnegative(),
  quotaLimit: z.number().int().positive(),
  lastTestedAt: z.string().nullable(),
  errorMessage: z.string().nullable(),
});
export type IntegrationConfigItem = z.infer<typeof IntegrationConfigItemSchema>;

export const SettingsSchema = z.object({
  integrations: z.array(IntegrationConfigItemSchema),
  whatsappChecklist: z.object({
    businessAccountConnected: z.boolean(),
    phoneNumberIdConfigured: z.boolean(),
    accessTokenValid: z.boolean(),
    webhookVerified: z.boolean(),
    approvedTemplatesSynced: z.boolean(),
    webhookUrl: z.string(),
    verifyTokenLast4: z.string().nullable(),
    phoneNumberId: z.string(),
    businessAccountId: z.string(),
  }),
  messaging: z.object({
    defaultLanguage: MessageLanguageEnum,
    defaultTone: MessageToneEnum,
    dailySendCap: z.number().int().min(1).max(500),
    sendingWindowStart: z.string(),
    sendingWindowEnd: z.string(),
    timezone: z.string(),
  }),
  campaignPreferences: z.object({
    requireManualApproval: z.boolean(),
    pauseOnHighFailureRate: z.boolean(),
    failureThresholdPercent: z.number().int().min(5).max(50),
    excludePreviouslyContactedDays: z.number().int().min(1).max(365),
  }),
  account: z.object({
    fullName: z.string().min(2),
    email: z.email(),
    businessBrandName: z.string().min(2),
    portfolioUrl: z.url().or(z.literal('')),
    workspaceName: z.string().min(2),
  }),
});
export type AppSettings = z.infer<typeof SettingsSchema>;

// Phase 4: Lead Management schemas
export const LeadQuerySchema = z.object({
  search: z.string().optional(),
  category: z.string().optional(),
  city: z.string().optional(),
  websiteStatus: z.union([WebsiteStatusEnum, z.literal('ALL')]).optional(),
  leadStatus: z.union([LeadStatusEnum, z.literal('ALL')]).optional(),
  eligibility: z.union([EligibilityEnum, z.literal('ALL')]).optional(),
  listId: z.string().optional(),
  /** Found on or after / before this moment. */
  createdFrom: z.iso.datetime().optional(),
  createdTo: z.iso.datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type LeadQuery = z.infer<typeof LeadQuerySchema>;

export const LeadsPaginatedResponseSchema = z.object({
  items: z.array(LeadSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type LeadsPaginatedResponse = z.infer<typeof LeadsPaginatedResponseSchema>;

/** Distinct values used to populate lead filter dropdowns (independent of pagination). */
export const LeadFacetsSchema = z.object({
  cities: z.array(z.string()),
  categories: z.array(z.string()),
});
export type LeadFacets = z.infer<typeof LeadFacetsSchema>;

/** IDs of every lead matching a filter, used for "Select all N matching". */
export const LeadIdsResponseSchema = z.object({
  ids: z.array(z.string()),
  total: z.number().int().nonnegative(),
  truncated: z.boolean(),
});
export type LeadIdsResponse = z.infer<typeof LeadIdsResponseSchema>;

export const UpdateLeadStatusRequestSchema = z.object({
  leadStatus: LeadStatusEnum,
  note: z.string().max(300).optional(),
});
export type UpdateLeadStatusRequest = z.infer<typeof UpdateLeadStatusRequestSchema>;

export const RecordConsentRequestSchema = z.object({
  basis: ConsentBasisEnum.refine((b) => b !== 'none', {
    error: 'A valid consent basis is required',
  }),
  note: z.string().trim().min(2).max(400),
});
export type RecordConsentRequest = z.infer<typeof RecordConsentRequestSchema>;

export const UpdateLeadNotesRequestSchema = z.object({
  notes: z.string().max(2000),
});
export type UpdateLeadNotesRequest = z.infer<typeof UpdateLeadNotesRequestSchema>;

export const BulkLeadActionRequestSchema = z.object({
  leadIds: z.array(z.string()).min(1).max(BULK_LEAD_ACTION_CHUNK),
  listId: z.string().optional(),
  leadStatus: LeadStatusEnum.optional(),
});
export type BulkLeadActionRequest = z.infer<typeof BulkLeadActionRequestSchema>;

export const CreateSavedListRequestSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).default(''),
});
export type CreateSavedListRequest = z.infer<typeof CreateSavedListRequestSchema>;

// Phase 5 & 6: Message Studio & Gemini AI schemas
export const GeminiProposalOutputSchema = z.object({
  businessName: z.string().min(1),
  suggestedFeatures: z.array(z.string().min(1)).min(1).max(5),
  message: z.string().min(10).max(900),
});
export type GeminiProposalOutput = z.infer<typeof GeminiProposalOutputSchema>;

export const GenerateMessageRequestSchema = z.object({
  leadId: z.string().min(1),
  language: MessageLanguageEnum,
  tone: MessageToneEnum,
  forceTemplate: z.boolean().optional(),
  forceRegenerate: z.boolean().optional(),
});
export type GenerateMessageRequest = z.infer<typeof GenerateMessageRequestSchema>;

export const BatchGenerateRequestSchema = z.object({
  leadIds: z.array(z.string().min(1)).min(1).max(25),
  language: MessageLanguageEnum,
  tone: MessageToneEnum,
  forceTemplate: z.boolean().optional(),
});
export type BatchGenerateRequest = z.infer<typeof BatchGenerateRequestSchema>;

export const BatchGenerateItemResultSchema = z.object({
  leadId: z.string(),
  success: z.boolean(),
  draft: MessageDraftSchema.nullable(),
  errorReason: z.string().nullable(),
});
export type BatchGenerateItemResult = z.infer<typeof BatchGenerateItemResultSchema>;

export const UpdateMessageDraftRequestSchema = z.object({
  body: z.string().min(1).max(1000).optional(),
  language: MessageLanguageEnum.optional(),
  tone: MessageToneEnum.optional(),
  approvalStatus: z.enum(['draft', 'awaiting_approval', 'rejected']).optional(),
});
export type UpdateMessageDraftRequest = z.infer<typeof UpdateMessageDraftRequestSchema>;

export const CreateTemplateRequestSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(1),
  language: MessageLanguageEnum,
  tone: MessageToneEnum,
  body: z.string().trim().min(5).max(1000),
  isDefault: z.boolean().optional(),
  whatsappTemplateName: z.string().nullable().optional(),
});
export type CreateTemplateRequest = z.infer<typeof CreateTemplateRequestSchema>;

/** One message shared by every business; {{business_name}} is filled in per lead. */
export const CommonMessageSchema = z.object({
  body: z.string(),
  language: MessageLanguageEnum,
  tone: MessageToneEnum,
});
export type CommonMessage = z.infer<typeof CommonMessageSchema>;

/** With a body the text is saved as is; without one a new message is written. */
export const UpdateCommonMessageRequestSchema = z.object({
  body: z.string().trim().min(5).max(1000).optional(),
  language: MessageLanguageEnum,
  tone: MessageToneEnum,
});
export type UpdateCommonMessageRequest = z.infer<typeof UpdateCommonMessageRequestSchema>;

export const UpdateCommonMessageResponseSchema = z.object({
  commonMessage: CommonMessageSchema,
  updatedDrafts: z.number().int().nonnegative(),
  /** Why AI could not write it, when a built-in message was used instead. */
  errorReason: z.string().nullable(),
});
export type UpdateCommonMessageResponse = z.infer<typeof UpdateCommonMessageResponseSchema>;

// Autopilot: find businesses, save them as leads and prepare their messages in one go.
export const AutopilotRequestSchema = z.object({
  city: DiscoveryFiltersSchema.shape.city,
  category: DiscoveryFiltersSchema.shape.category.default('All'),
  /** How many new businesses to prepare messages for. */
  target: z.number().int().min(1).max(50).default(25),
  language: MessageLanguageEnum.default('English'),
  tone: MessageToneEnum.default('Friendly'),
  /** Continue with other big cities once this location has nothing new. */
  otherCities: z.boolean().default(true),
});
export type AutopilotRequest = z.infer<typeof AutopilotRequestSchema>;

export const SaveAutopilotPlanRequestSchema = AutopilotRequestSchema.extend({
  enabled: z.boolean(),
  /** Hour of the day in India (0-23) at which the daily run starts. */
  hour: z.number().int().min(0).max(23),
});
export type SaveAutopilotPlanRequest = z.infer<typeof SaveAutopilotPlanRequestSchema>;

export const AutopilotPlanSchema = SaveAutopilotPlanRequestSchema.extend({
  lastRunAt: z.string().nullable(),
  lastMessagesReady: z.number().int().nonnegative().nullable(),
  lastError: z.string().nullable(),
});
export type AutopilotPlan = z.infer<typeof AutopilotPlanSchema>;

export const AutopilotPlanResponseSchema = z.object({ plan: AutopilotPlanSchema.nullable() });
export type AutopilotPlanResponse = z.infer<typeof AutopilotPlanResponseSchema>;

export const AutopilotResponseSchema = z.object({
  found: z.number().int().nonnegative(),
  withoutWebsite: z.number().int().nonnegative(),
  alreadyInLeads: z.number().int().nonnegative(),
  noPhone: z.number().int().nonnegative(),
  leadsSaved: z.number().int().nonnegative(),
  messagesReady: z.number().int().nonnegative(),
  /** Locations searched in this run. */
  locations: z.array(z.string()),
  /** True when every location was already searched to the end. */
  exhausted: z.boolean(),
});
export type AutopilotResponse = z.infer<typeof AutopilotResponseSchema>;

/** AI requests made today against the app's own daily limit (GEMINI_DAILY_QUOTA_LIMIT). */
export const AiQuotaSchema = z.object({
  usedToday: z.number().int().nonnegative(),
  dailyLimit: z.number().int().positive(),
  configured: z.boolean(),
});
export type AiQuota = z.infer<typeof AiQuotaSchema>;

export const StudioDatasetResponseSchema = z.object({
  drafts: z.array(MessageDraftSchema),
  commonMessage: CommonMessageSchema.nullable(),
  templates: z.array(MessageTemplateSchema),
  aiConfigured: z.boolean(),
  aiQuotaExhausted: z.boolean(),
});
export type StudioDatasetResponse = z.infer<typeof StudioDatasetResponseSchema>;

// Phase 7 & 8: WhatsApp & Campaigns schemas
export const CreateCampaignRequestSchema = CampaignWizardSchema;
export type CreateCampaignRequest = z.infer<typeof CreateCampaignRequestSchema>;

export const UpdateSettingsRequestSchema = z.object({
  messaging: SettingsSchema.shape.messaging.optional(),
  campaignPreferences: SettingsSchema.shape.campaignPreferences.optional(),
  account: SettingsSchema.shape.account.optional(),
  whatsappConfig: z
    .object({
      phoneNumberId: z.string().optional(),
      businessAccountId: z.string().optional(),
      webhookUrl: z.string().optional(),
    })
    .optional(),
  secrets: z
    .object({
      geminiApiKey: z.string().optional(),
      placesApiKey: z.string().optional(),
      whatsappAccessToken: z.string().optional(),
      whatsappAppSecret: z.string().optional(),
      whatsappVerifyToken: z.string().optional(),
    })
    .optional(),
});
export type UpdateSettingsRequest = z.infer<typeof UpdateSettingsRequestSchema>;
