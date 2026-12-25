import type {
  AiQuota,
  AuthUser,
  BatchGenerateItemResult,
  BatchGenerateRequest,
  CommonMessage,
  CreateTemplateRequest,
  GenerateMessageRequest,
  LeadStatus,
  MarkDraftSentRequest,
  MarkDraftSentResponse,
  MessageDraft,
  MessageLanguage,
  MessageTemplate,
  MessageTone,
  StudioDatasetResponse,
  UpdateCommonMessageRequest,
  UpdateCommonMessageResponse,
  UpdateMessageDraftRequest,
} from '@lead-finder/shared';
import { COMMON_MESSAGE_CATEGORY } from '@lead-finder/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { ApiUsageModel } from '../../models/ApiUsage.model.js';
import { AuditLogModel } from '../../models/AuditLog.model.js';
import { LeadModel } from '../../models/Lead.model.js';
import { MessageModel } from '../../models/Message.model.js';
import { TemplateModel } from '../../models/Template.model.js';
import type { AiMessageProvider } from '../ai/aiProvider.interface.js';
import { GeminiMessageProvider } from '../ai/geminiProvider.js';
import { buildMessageCacheKey, getMappedFeaturesForCategory } from '../ai/messageCache.js';
import { resolveWorkspaceCredentials } from '../settings/settings.service.js';

/** Statuses a lead leaves for "Contacted" once a message goes out; later ones are kept. */
const PRE_CONTACT_STATUSES: ReadonlySet<LeadStatus> = new Set<LeadStatus>([
  'New',
  'Verified',
  'Selected',
  'Message Generated',
  'Awaiting Approval',
  'Eligible for Outreach',
]);

export function renderTemplateBody(params: {
  templateBody: string;
  businessName: string;
  city: string;
  features: readonly string[];
}): string {
  const joinedFeatures = params.features.slice(0, 3).join(', ');
  return params.templateBody
    .replace(/\{\{business_name\}\}/g, params.businessName)
    .replace(/\{\{city\}\}/g, params.city)
    .replace(/\{\{features\}\}/g, joinedFeatures);
}

/**
 * Built-in drafts used when Gemini is unavailable. Several per language and tone so
 * "Regenerate" still gives a different message. No location on purpose.
 */
export const BUILTIN_FALLBACK_TEMPLATES: Record<
  MessageLanguage,
  Record<MessageTone, readonly string[]>
> = {
  English: {
    Friendly: [
      "Hi *{{business_name}}*! 👋 I couldn't find a website for your business. A simple one would let new customers see what you offer and contact you in one tap.\n\nShall I make a free sample for you to see? No pressure.",
      "Hi *{{business_name}}*! Most people check a business online before they call or visit, and right now they can't find a website for yours.\n\nCan I make you a free sample to show how it could look?",
      'Hi *{{business_name}}*! I make simple websites for businesses like yours, so customers can see your work and reach you easily.\n\nWould you like me to make a free sample for you?',
    ],
    Professional: [
      "Hello *{{business_name}}*, I noticed your business doesn't have a website yet. A simple one helps new customers trust you and reach you quickly.\n\nMay I prepare a free sample for you to look at?",
      "Hello *{{business_name}}*, a website lets customers see your services and contact you directly, even when you're busy.\n\nWould you like me to prepare a free sample? No obligation.",
      'Hello *{{business_name}}*, I build simple, professional websites for businesses like yours.\n\nCould I show you a free sample of how yours could look?',
    ],
  },
  Hindi: {
    Friendly: [
      'नमस्ते *{{business_name}}*! 👋 हमें आपके बिज़नेस की कोई website नहीं मिली। एक simple website से नए ग्राहक आपका काम देख पाएँगे और आसानी से संपर्क कर पाएँगे।\n\nक्या हम आपके लिए एक free sample बना दें?',
      'नमस्ते *{{business_name}}*! आजकल ग्राहक कॉल करने से पहले online देखते हैं, पर अभी आपकी कोई website नहीं है।\n\nक्या हम एक free sample बनाकर दिखाएँ कि आपकी website कैसी दिखेगी?',
    ],
    Professional: [
      'नमस्ते *{{business_name}}*, हमने देखा कि आपके बिज़नेस की अभी कोई website नहीं है। Website से नए ग्राहकों का भरोसा बढ़ता है।\n\nक्या हम आपके लिए एक free sample तैयार करें?',
      'नमस्ते *{{business_name}}*, website से ग्राहक आपकी सेवाएँ देख सकते हैं और सीधे आपसे संपर्क कर सकते हैं।\n\nक्या हम आपके लिए एक free sample तैयार करें? कोई बाध्यता नहीं।',
    ],
  },
  Gujarati: {
    Friendly: [
      'નમસ્તે *{{business_name}}*! 👋 મને તમારા બિઝનેસની કોઈ website ન મળી. એક સરળ website થી નવા ગ્રાહકો તમારું કામ જોઈ શકશે અને સહેલાઈથી સંપર્ક કરી શકશે.\n\nશું હું તમારા માટે એક free sample બનાવી આપું?',
      'નમસ્તે *{{business_name}}*! આજકાલ ગ્રાહકો કૉલ કરતા પહેલા online જુએ છે, પણ હજી તમારી કોઈ website નથી.\n\nશું હું એક free sample બનાવીને બતાવું કે તમારી website કેવી દેખાશે?',
    ],
    Professional: [
      'નમસ્તે *{{business_name}}*, મેં જોયું કે તમારા બિઝનેસની હજી કોઈ website નથી. Website થી નવા ગ્રાહકોનો વિશ્વાસ વધે છે.\n\nશું હું તમારા માટે એક free sample તૈયાર કરું?',
      'નમસ્તે *{{business_name}}*, website થી ગ્રાહકો તમારી સેવાઓ જોઈ શકે છે અને સીધો તમારો સંપર્ક કરી શકે છે.\n\nશું હું તમારા માટે એક free sample તૈયાર કરું? કોઈ બંધન નથી.',
    ],
  },
};

export function buildBuiltinFallbackTemplate(
  language: MessageLanguage,
  tone: MessageTone,
  random: () => number = Math.random,
): string {
  const variants = BUILTIN_FALLBACK_TEMPLATES[language][tone];
  const index = Math.floor(random() * variants.length) % variants.length;
  return variants[index] ?? variants[0] ?? '';
}

export class StudioService {
  private readonly aiProvider: AiMessageProvider;
  private readonly hasExplicitProvider: boolean;
  private readonly dailyQuotaLimit: number;

  constructor(
    aiProvider?: AiMessageProvider,
    dailyQuotaLimit: number = env.GEMINI_DAILY_QUOTA_LIMIT,
  ) {
    this.hasExplicitProvider = Boolean(aiProvider);
    this.aiProvider = aiProvider ?? new GeminiMessageProvider();
    this.dailyQuotaLimit = dailyQuotaLimit;
  }

  private async getAiProviderForAuth(auth: AuthUser): Promise<AiMessageProvider> {
    if (this.hasExplicitProvider) {
      return this.aiProvider;
    }
    const creds = await resolveWorkspaceCredentials(auth);
    return new GeminiMessageProvider(creds.geminiApiKey, creds.geminiModel);
  }

  private async countAiRequestsToday(auth: AuthUser): Promise<number> {
    const usage = await ApiUsageModel.aggregate<{ total: number }>([
      {
        $match: {
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          provider: 'gemini',
          dateKey: new Date().toISOString().slice(0, 10),
        },
      },
      { $group: { _id: null, total: { $sum: '$requestCount' } } },
    ]);
    return usage[0]?.total ?? 0;
  }

  public async getAiQuota(auth: AuthUser): Promise<AiQuota> {
    const [usedToday, provider] = await Promise.all([
      this.countAiRequestsToday(auth),
      this.getAiProviderForAuth(auth),
    ]);
    return {
      usedToday,
      dailyLimit: this.dailyQuotaLimit,
      configured: provider.isConfigured(),
    };
  }

  public async getStudioDataset(auth: AuthUser): Promise<StudioDatasetResponse> {
    const [messages, templates, leads, activeAiProvider] = await Promise.all([
      MessageModel.find({ userId: auth.userId, workspaceId: auth.workspaceId })
        .sort({ updatedAt: -1 })
        .lean(),
      TemplateModel.find({ userId: auth.userId, workspaceId: auth.workspaceId })
        .sort({ updatedAt: -1 })
        .lean(),
      LeadModel.find({ userId: auth.userId, workspaceId: auth.workspaceId })
        .select({
          _id: 1,
          name: 1,
          category: 1,
          city: 1,
          phone: 1,
          leadStatus: 1,
          lastContactedAt: 1,
          createdAt: 1,
          searchedIn: 1,
        })
        .lean(),
      this.getAiProviderForAuth(auth),
    ]);

    const leadMap = new Map(leads.map((l) => [String(l._id), l]));
    const common = templates.find((t) => t.category === COMMON_MESSAGE_CATEGORY);
    const commonId = common ? String(common._id) : null;

    const drafts: MessageDraft[] = messages.flatMap((m) => {
      const lead = leadMap.get(m.leadId);
      // The lead was deleted: its message has nobody to go to.
      if (!lead) return [];
      return {
        id: String(m._id),
        leadId: m.leadId,
        businessName: lead.name,
        phone: lead.phone ?? null,
        category: lead.category,
        city: lead.city,
        suggestedFeatures: m.suggestedFeatures,
        language: m.language,
        tone: m.tone,
        source: m.source,
        approvalStatus: m.approvalStatus,
        body: m.body,
        templateId: m.templateId,
        generatedAt: m.createdAt.toISOString(),
        approvedAt: m.approvedAt ? m.approvedAt.toISOString() : null,
        errorReason: null,
        leadStatus: lead.leadStatus,
        lastContactedAt: lead.lastContactedAt ?? null,
        leadCreatedAt: lead.createdAt.toISOString(),
        location: lead.searchedIn ?? lead.city,
        usesCommonMessage: commonId !== null && m.templateId === commonId,
      };
    });

    const usedToday = await this.countAiRequestsToday(auth);

    return {
      drafts,
      commonMessage: common
        ? { body: common.body, language: common.language, tone: common.tone }
        : null,
      templates: templates
        .filter((t) => t.category !== COMMON_MESSAGE_CATEGORY)
        .map((t) => ({
          id: String(t._id),
          name: t.name,
          category: t.category,
          language: t.language,
          tone: t.tone,
          body: t.body,
          isDefault: t.isDefault,
          whatsappTemplateName: t.whatsappTemplateName,
          whatsappTemplateApproved: t.whatsappTemplateApproved,
          updatedAt: t.updatedAt.toISOString(),
        })),
      aiConfigured: activeAiProvider.isConfigured(),
      aiQuotaExhausted: usedToday >= this.dailyQuotaLimit,
    };
  }

  public async generateForLead(
    auth: AuthUser,
    request: GenerateMessageRequest,
  ): Promise<MessageDraft> {
    const lead = await LeadModel.findOne({
      _id: request.leadId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    }).lean();

    if (!lead) {
      throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    }

    const features = getMappedFeaturesForCategory(lead.category);
    const cacheKey = buildMessageCacheKey({
      leadId: String(lead._id),
      language: request.language,
      tone: request.tone,
      features,
    });

    if (!request.forceRegenerate && !request.forceTemplate) {
      const cached = await MessageModel.findOne({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        cacheKey,
      }).lean();

      if (cached) {
        return {
          id: String(cached._id),
          leadId: cached.leadId,
          businessName: lead.name,
          phone: lead.phone ?? null,
          category: lead.category,
          city: lead.city,
          suggestedFeatures: cached.suggestedFeatures,
          language: cached.language,
          tone: cached.tone,
          source: cached.source,
          approvalStatus: cached.approvalStatus,
          body: cached.body,
          templateId: cached.templateId,
          generatedAt: cached.createdAt.toISOString(),
          approvedAt: cached.approvedAt ? cached.approvedAt.toISOString() : null,
          errorReason: null,
        };
      }
    }

    // On "Regenerate", the current draft is what the user rejected: the new one must differ.
    const previousBody = request.forceRegenerate
      ? ((
          await MessageModel.findOne(
            { userId: auth.userId, workspaceId: auth.workspaceId, leadId: String(lead._id) },
            { body: 1 },
          ).lean()
        )?.body ?? '')
      : '';

    let source: 'ai' | 'template' = 'template';
    let body = '';
    let templateId: string | null = null;
    let suggestedFeatures = [...features];
    let errorReason: string | null = null;

    const todayIso = new Date().toISOString();
    const dateKey = todayIso.slice(0, 10);
    const monthKey = todayIso.slice(0, 7);

    const activeAiProvider = await this.getAiProviderForAuth(auth);

    if (!request.forceTemplate && activeAiProvider.isConfigured()) {
      try {
        const aiResult = await activeAiProvider.generateMessage({
          businessName: lead.name,
          category: lead.category,
          features,
          language: request.language,
          tone: request.tone,
          avoidMessage: previousBody || undefined,
        });
        source = 'ai';
        body = aiResult.message;
        suggestedFeatures = aiResult.suggestedFeatures;

        await ApiUsageModel.create({
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          provider: 'gemini',
          operation: 'gemini:generateContent',
          requestCount: 1,
          dateKey,
          monthKey,
          status: 'success',
        });
      } catch (err) {
        const code = err instanceof AppError ? err.code : 'GEMINI_ERROR';
        errorReason =
          err instanceof Error ? err.message : 'AI generation failed; used template fallback.';
        await ApiUsageModel.create({
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          provider: 'gemini',
          operation: 'gemini:generateContent',
          requestCount: 1,
          dateKey,
          monthKey,
          status: 'error',
          errorCode: code,
        });
      }
    }

    if (source === 'template' || !body) {
      const matchedTemplate =
        (await TemplateModel.findOne({
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          language: request.language,
          category: lead.category,
          isDefault: true,
        }).lean()) ??
        (await TemplateModel.findOne({
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          language: request.language,
          // The common message has its own flow; reusing it here would make every
          // "Regenerate" without AI return the same text.
          category: { $ne: COMMON_MESSAGE_CATEGORY },
        }).lean());

      templateId = matchedTemplate ? String(matchedTemplate._id) : null;
      const render = (templateBody: string) =>
        renderTemplateBody({ templateBody, businessName: lead.name, city: lead.city, features });

      if (matchedTemplate) {
        body = render(matchedTemplate.body);
      } else {
        // Pick a built-in variant that differs from the draft being replaced.
        body = render(buildBuiltinFallbackTemplate(request.language, request.tone));
        for (let attempt = 0; attempt < 6 && previousBody && body === previousBody; attempt += 1) {
          body = render(buildBuiltinFallbackTemplate(request.language, request.tone));
        }
      }
      source = 'template';
    }

    const saved = await MessageModel.findOneAndUpdate(
      { userId: auth.userId, workspaceId: auth.workspaceId, leadId: String(lead._id) },
      {
        $set: {
          cacheKey,
          language: request.language,
          tone: request.tone,
          source,
          approvalStatus: 'awaiting_approval',
          body,
          suggestedFeatures,
          templateId,
          approvedAt: null,
        },
      },
      { upsert: true, new: true },
    ).lean();

    const shouldAdvanceLeadStatus =
      lead.leadStatus === 'New' ||
      lead.leadStatus === 'Verified' ||
      lead.leadStatus === 'Selected' ||
      lead.leadStatus === 'Message Generated';

    await LeadModel.updateOne(
      { _id: lead._id, userId: auth.userId, workspaceId: auth.workspaceId },
      {
        ...(shouldAdvanceLeadStatus ? { $set: { leadStatus: 'Awaiting Approval' as const } } : {}),
        $push: {
          messageHistory: {
            id: `mh-${Date.now()}`,
            campaignId: null,
            campaignName: 'Message Studio',
            body,
            language: request.language,
            direction: 'outbound',
            deliveryStatus: 'pending',
            timestamp: new Date().toISOString(),
          },
        },
      },
    );

    return {
      id: String(saved._id),
      leadId: saved.leadId,
      businessName: lead.name,
      phone: lead.phone ?? null,
      category: lead.category,
      city: lead.city,
      suggestedFeatures: saved.suggestedFeatures,
      language: saved.language,
      tone: saved.tone,
      source: saved.source,
      approvalStatus: saved.approvalStatus,
      body: saved.body,
      templateId: saved.templateId,
      generatedAt: saved.createdAt.toISOString(),
      approvedAt: null,
      errorReason,
    };
  }

  public async batchGenerate(
    auth: AuthUser,
    payload: BatchGenerateRequest,
  ): Promise<BatchGenerateItemResult[]> {
    const results: BatchGenerateItemResult[] = [];
    for (const leadId of payload.leadIds) {
      try {
        const draft = await this.generateForLead(auth, {
          leadId,
          language: payload.language,
          tone: payload.tone,
          forceTemplate: payload.forceTemplate,
        });
        results.push({ leadId, success: true, draft, errorReason: null });
      } catch (err) {
        results.push({
          leadId,
          success: false,
          draft: null,
          errorReason: err instanceof Error ? err.message : 'Generation failed.',
        });
      }
    }
    return results;
  }

  public async updateDraft(
    auth: AuthUser,
    draftId: string,
    payload: UpdateMessageDraftRequest,
  ): Promise<MessageDraft> {
    const existing = await MessageModel.findOne({
      _id: draftId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });
    if (!existing) {
      throw new AppError(404, 'DRAFT_NOT_FOUND', 'Message draft not found.');
    }
    if (existing.approvalStatus === 'approved') {
      throw new AppError(
        400,
        'DRAFT_LOCKED_APPROVED',
        'Approved messages are locked. Unapprove before editing.',
      );
    }

    if (payload.body !== undefined && payload.body !== existing.body) {
      existing.body = payload.body;
      // Hand-edited: from now on this business keeps its own message.
      existing.templateId = null;
    }
    if (payload.language !== undefined) existing.language = payload.language;
    if (payload.tone !== undefined) existing.tone = payload.tone;
    if (payload.approvalStatus !== undefined) existing.approvalStatus = payload.approvalStatus;
    await existing.save();

    const lead = await LeadModel.findById(existing.leadId).lean();
    return {
      id: String(existing._id),
      leadId: existing.leadId,
      businessName: lead?.name ?? 'Business',
      phone: lead?.phone ?? null,
      category: lead?.category ?? 'Other local businesses',
      city: lead?.city ?? '',
      suggestedFeatures: existing.suggestedFeatures,
      language: existing.language,
      tone: existing.tone,
      source: existing.source,
      approvalStatus: existing.approvalStatus,
      body: existing.body,
      templateId: existing.templateId,
      generatedAt: existing.createdAt.toISOString(),
      approvedAt: existing.approvedAt ? existing.approvedAt.toISOString() : null,
      errorReason: null,
    };
  }

  public async setApproval(
    auth: AuthUser,
    draftId: string,
    approved: boolean,
  ): Promise<MessageDraft> {
    const existing = await MessageModel.findOne({
      _id: draftId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });
    if (!existing) {
      throw new AppError(404, 'DRAFT_NOT_FOUND', 'Message draft not found.');
    }
    if (approved && existing.body.trim().length === 0) {
      throw new AppError(400, 'EMPTY_DRAFT', 'Cannot approve an empty message.');
    }

    existing.approvalStatus = approved ? 'approved' : 'awaiting_approval';
    existing.approvedAt = approved ? new Date() : null;
    await existing.save();

    const targetLead = await LeadModel.findById(existing.leadId).lean();
    if (targetLead) {
      const canSetEligible =
        approved &&
        targetLead.eligibility === 'ELIGIBLE' &&
        (targetLead.leadStatus === 'Awaiting Approval' ||
          targetLead.leadStatus === 'Message Generated' ||
          targetLead.leadStatus === 'Selected');
      const canRevertToAwaiting = !approved && targetLead.leadStatus === 'Eligible for Outreach';

      const statusUpdate = canSetEligible
        ? { leadStatus: 'Eligible for Outreach' as const }
        : canRevertToAwaiting
          ? { leadStatus: 'Awaiting Approval' as const }
          : {};

      await LeadModel.updateOne(
        { _id: existing.leadId, userId: auth.userId, workspaceId: auth.workspaceId },
        {
          ...(Object.keys(statusUpdate).length > 0 ? { $set: statusUpdate } : {}),
          $push: {
            messageHistory: {
              id: `mh-${Date.now()}`,
              campaignId: null,
              campaignName: 'Message Studio',
              body: existing.body,
              language: existing.language,
              direction: 'outbound',
              deliveryStatus: approved ? 'scheduled' : 'pending',
              timestamp: new Date().toISOString(),
            },
          },
        },
      );
    }

    await AuditLogModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      action: approved ? 'message.approved' : 'message.rejected',
      targetType: 'message',
      targetId: String(existing._id),
      summary: approved ? 'Approved proposal draft for outreach' : 'Unapproved proposal draft',
      metadata: { leadId: existing.leadId },
    });

    const lead = await LeadModel.findById(existing.leadId).lean();
    return {
      id: String(existing._id),
      leadId: existing.leadId,
      businessName: lead?.name ?? 'Business',
      phone: lead?.phone ?? null,
      category: lead?.category ?? 'Other local businesses',
      city: lead?.city ?? '',
      suggestedFeatures: existing.suggestedFeatures,
      language: existing.language,
      tone: existing.tone,
      source: existing.source,
      approvalStatus: existing.approvalStatus,
      body: existing.body,
      templateId: existing.templateId,
      generatedAt: existing.createdAt.toISOString(),
      approvedAt: existing.approvedAt ? existing.approvedAt.toISOString() : null,
      errorReason: null,
    };
  }

  /**
   * Records that the user opened this draft in their own WhatsApp to send it.
   * The site cannot see whether Send was pressed inside WhatsApp, so this marks the
   * lead as contacted when the chat is handed over.
   */
  public async markSentViaWhatsApp(
    auth: AuthUser,
    draftId: string,
    payload: MarkDraftSentRequest,
  ): Promise<MarkDraftSentResponse> {
    const draft = await MessageModel.findOne({
      _id: draftId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    }).lean();
    if (!draft) {
      throw new AppError(404, 'DRAFT_NOT_FOUND', 'Message draft not found.');
    }

    const lead = await LeadModel.findOne({
      _id: draft.leadId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    }).lean();
    if (!lead) {
      throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    }
    if (!lead.phone) {
      throw new AppError(400, 'LEAD_HAS_NO_PHONE', 'This lead has no phone number.');
    }
    if (lead.leadStatus === 'Opted Out') {
      throw new AppError(409, 'LEAD_OPTED_OUT', 'This business has opted out of messages.');
    }

    const now = new Date().toISOString();
    const nextStatus: LeadStatus = PRE_CONTACT_STATUSES.has(lead.leadStatus)
      ? 'Contacted'
      : lead.leadStatus;

    await LeadModel.updateOne(
      { _id: lead._id, userId: auth.userId, workspaceId: auth.workspaceId },
      {
        $set: { leadStatus: nextStatus, lastContactedAt: now },
        $push: {
          messageHistory: {
            id: `mh-${Date.now()}`,
            campaignId: null,
            campaignName: 'WhatsApp (sent from your phone)',
            body: payload.body,
            language: draft.language,
            direction: 'outbound',
            deliveryStatus: 'sent',
            timestamp: now,
          },
          ...(nextStatus !== lead.leadStatus
            ? {
                statusHistory: {
                  id: `st-${Date.now()}`,
                  fromStatus: lead.leadStatus,
                  toStatus: nextStatus,
                  changedAt: now,
                  changedBy: 'Message Studio',
                  note: 'Opened in WhatsApp to send.',
                },
              }
            : {}),
        },
      },
    );

    // Sending is the approval: lock the text and take it out of the "awaiting approval" count.
    await MessageModel.updateOne(
      { _id: draft._id },
      { $set: { approvalStatus: 'approved', approvedAt: new Date(now) } },
    );

    await AuditLogModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      action: 'message.sent_whatsapp_manual',
      targetType: 'message',
      targetId: String(draft._id),
      summary: `Opened WhatsApp chat with ${lead.name} to send the proposal`,
      metadata: { leadId: draft.leadId },
    });

    return { leadId: draft.leadId, leadStatus: nextStatus, lastContactedAt: now };
  }

  /** The shared message as stored, written on first use. */
  private async getCommonTemplate(auth: AuthUser) {
    return TemplateModel.findOne({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      category: COMMON_MESSAGE_CATEGORY,
    }).lean();
  }

  /**
   * Writes one message with {{business_name}} left in place, so a single AI call covers
   * every business. Falls back to a built-in message when AI is unavailable.
   */
  private async composeCommonBody(
    auth: AuthUser,
    language: MessageLanguage,
    tone: MessageTone,
    previousBody: string,
  ): Promise<{ body: string; errorReason: string | null }> {
    const provider = await this.getAiProviderForAuth(auth);
    let errorReason: string | null = null;

    if (provider.isConfigured()) {
      const today = new Date().toISOString();
      let errorCode: string | undefined;
      try {
        const result = await provider.generateMessage({
          businessName: '{{business_name}}',
          category: 'local',
          features: ['Services overview', 'Work gallery', 'Timings', 'Contact'],
          language,
          tone,
          avoidMessage: previousBody || undefined,
        });
        if (result.message.includes('{{business_name}}')) {
          return { body: result.message, errorReason: null };
        }
        errorCode = 'GEMINI_MISSING_PLACEHOLDER';
        errorReason = 'AI left out the business name.';
      } catch (err) {
        errorCode = err instanceof AppError ? err.code : 'GEMINI_ERROR';
        errorReason = err instanceof Error ? err.message : 'AI generation failed.';
      } finally {
        await ApiUsageModel.create({
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          provider: 'gemini',
          operation: 'gemini:generateContent',
          requestCount: 1,
          dateKey: today.slice(0, 10),
          monthKey: today.slice(0, 7),
          status: errorCode ? 'error' : 'success',
          ...(errorCode ? { errorCode } : {}),
        });
      }
    }

    const variants = BUILTIN_FALLBACK_TEMPLATES[language][tone].filter((v) => v !== previousBody);
    const body = variants[Math.floor(Math.random() * variants.length)];
    return { body: body ?? buildBuiltinFallbackTemplate(language, tone), errorReason };
  }

  /**
   * Saves (or rewrites) the common message and applies it to every unsent draft that
   * still follows it. Drafts the user edited or regenerated on their own are kept.
   */
  public async updateCommonMessage(
    auth: AuthUser,
    request: UpdateCommonMessageRequest,
  ): Promise<UpdateCommonMessageResponse> {
    const { language, tone } = request;
    const scope = { userId: auth.userId, workspaceId: auth.workspaceId };
    const previous = await this.getCommonTemplate(auth);
    const { body, errorReason } = request.body
      ? { body: request.body, errorReason: null }
      : await this.composeCommonBody(auth, language, tone, previous?.body ?? '');

    const saved = await TemplateModel.findOneAndUpdate(
      { ...scope, category: COMMON_MESSAGE_CATEGORY },
      { $set: { name: 'Common message', language, tone, body, isDefault: false } },
      { upsert: true, new: true },
    ).lean();

    const drafts = await MessageModel.find(
      { ...scope, templateId: String(saved._id), approvalStatus: { $ne: 'approved' } },
      { leadId: 1 },
    ).lean();
    const leads = await LeadModel.find(
      { ...scope, _id: { $in: drafts.map((d) => d.leadId) }, lastContactedAt: null },
      { name: 1, city: 1, category: 1 },
    ).lean();

    if (leads.length > 0) {
      await MessageModel.bulkWrite(
        leads.map((lead) => ({
          updateOne: {
            filter: {
              ...scope,
              leadId: String(lead._id),
              templateId: String(saved._id),
              approvalStatus: { $ne: 'approved' as const },
            },
            update: {
              $set: {
                body: renderTemplateBody({
                  templateBody: body,
                  businessName: lead.name,
                  city: lead.city,
                  features: getMappedFeaturesForCategory(lead.category),
                }),
                language,
                tone,
              },
            },
          },
        })),
      );
    }

    return { commonMessage: { body, language, tone }, updatedDrafts: leads.length, errorReason };
  }

  /**
   * Makes a ready-to-send draft from the common message for each lead. Skips leads
   * without a phone, and any phone number that already has a draft, was contacted or
   * opted out, even when it is listed under another business name.
   */
  public async prepareDraftsFromCommon(
    auth: AuthUser,
    leadIds: readonly string[],
    defaults: Pick<CommonMessage, 'language' | 'tone'>,
  ): Promise<number> {
    if (leadIds.length === 0) return 0;
    const scope = { userId: auth.userId, workspaceId: auth.workspaceId };

    let common = await this.getCommonTemplate(auth);
    if (common?.language !== defaults.language || common.tone !== defaults.tone) {
      await this.updateCommonMessage(auth, defaults);
      common = await this.getCommonTemplate(auth);
    }
    if (!common) return 0;
    const commonId = String(common._id);

    const leads = await LeadModel.find({
      ...scope,
      _id: { $in: leadIds },
      normalizedPhone: { $ne: null },
    }).lean();
    const samePhone = await LeadModel.find(
      { ...scope, normalizedPhone: { $in: leads.map((l) => l.normalizedPhone) } },
      { normalizedPhone: 1, leadStatus: 1, lastContactedAt: 1 },
    ).lean();
    const drafted = new Set(
      (
        await MessageModel.find(
          { ...scope, leadId: { $in: samePhone.map((l) => String(l._id)) } },
          { leadId: 1 },
        ).lean()
      ).map((m) => m.leadId),
    );
    const usedPhones = new Set(
      samePhone
        .filter(
          (l) =>
            l.lastContactedAt !== null ||
            !PRE_CONTACT_STATUSES.has(l.leadStatus) ||
            drafted.has(String(l._id)),
        )
        .map((l) => l.normalizedPhone),
    );

    const ready = leads.filter((lead) => {
      if (usedPhones.has(lead.normalizedPhone)) return false;
      usedPhones.add(lead.normalizedPhone);
      return true;
    });
    if (ready.length === 0) return 0;

    const { body, language, tone } = common;
    await MessageModel.insertMany(
      ready.map((lead) => {
        const features = [...getMappedFeaturesForCategory(lead.category)];
        return {
          ...scope,
          leadId: String(lead._id),
          cacheKey: `common:${commonId}`,
          language,
          tone,
          source: 'template' as const,
          approvalStatus: 'awaiting_approval' as const,
          body: renderTemplateBody({
            templateBody: body,
            businessName: lead.name,
            city: lead.city,
            features,
          }),
          suggestedFeatures: features,
          templateId: commonId,
          approvedAt: null,
        };
      }),
    );
    await LeadModel.updateMany(
      { ...scope, _id: { $in: ready.map((l) => l._id) } },
      { $set: { leadStatus: 'Awaiting Approval' } },
    );
    return ready.length;
  }

  public async createTemplate(
    auth: AuthUser,
    payload: CreateTemplateRequest,
  ): Promise<MessageTemplate> {
    if (payload.isDefault) {
      await TemplateModel.updateMany(
        {
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          category: payload.category,
          language: payload.language,
        },
        { $set: { isDefault: false } },
      );
    }

    const created = await TemplateModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      name: payload.name,
      category: payload.category,
      language: payload.language,
      tone: payload.tone,
      body: payload.body,
      isDefault: payload.isDefault ?? false,
      whatsappTemplateName: payload.whatsappTemplateName ?? null,
      whatsappTemplateApproved: Boolean(payload.whatsappTemplateName),
    });

    return {
      id: String(created._id),
      name: created.name,
      category: created.category,
      language: created.language,
      tone: created.tone,
      body: created.body,
      isDefault: created.isDefault,
      whatsappTemplateName: created.whatsappTemplateName,
      whatsappTemplateApproved: created.whatsappTemplateApproved,
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  public async deleteTemplate(auth: AuthUser, templateId: string): Promise<{ deleted: boolean }> {
    const deleted = await TemplateModel.findOneAndDelete({
      _id: templateId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    }).lean();
    if (!deleted) {
      throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template not found.');
    }
    return { deleted: true };
  }
}
