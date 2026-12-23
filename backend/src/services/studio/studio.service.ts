import type {
  AuthUser,
  BatchGenerateItemResult,
  BatchGenerateRequest,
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
  UpdateMessageDraftRequest,
} from '@lead-finder/shared';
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
      "Hi *{{business_name}}*! 👋 I was looking for businesses like yours on Google and noticed you don't have a website yet.\n\nA simple site lets new customers see what you offer and message you on WhatsApp in one tap.\n\nCan I make a free sample homepage for you to look at?\n\nReply STOP to opt out.",
      "Hi *{{business_name}}*! Most customers now check a business online before they visit or call, and right now they can't find a website for you.\n\nI build clean, mobile-friendly websites with {{features}}.\n\nWould you like to see a quick sample?\n\nReply STOP to opt out.",
      'Hello *{{business_name}}*! When someone searches for a place like yours, the businesses with a website usually get the call first.\n\nI can set up a simple site that looks great on phones and is easy to update.\n\nShall I send you a free demo?\n\nReply STOP to opt out.',
    ],
    Professional: [
      "Hello *{{business_name}}*,\n\nI noticed your business doesn't have a website yet. Many new customers look a business up online before contacting it, and a website helps them trust you and reach you quickly.\n\nMay I share a free sample design for your business?\n\nReply STOP to opt out.",
      "Hello *{{business_name}}*,\n\nA professional website helps new customers find your business, see your services and contact you directly on WhatsApp.\n\nI'd be happy to prepare a free sample homepage, with no obligation. Would that be useful?\n\nReply STOP to opt out.",
      'Hello *{{business_name}}*,\n\nCustomers searching online tend to choose the businesses they can see clearly, and at the moment there is no website for yours.\n\nI build simple, fast websites with {{features}}. Would you be open to a quick look at a free demo?\n\nReply STOP to opt out.',
    ],
  },
  Hindi: {
    Friendly: [
      'नमस्ते *{{business_name}}*! 👋 हमने देखा कि आपकी अभी कोई website नहीं है।\n\nआजकल ज़्यादातर ग्राहक पहले Google पर देखते हैं, फिर कॉल करते हैं। एक simple website से वे आपकी सर्विस देख पाएँगे और सीधे WhatsApp पर मैसेज कर पाएँगे।\n\nक्या हम आपके लिए एक free sample design बना दें?\n\nमैसेज बंद करने के लिए STOP लिखें।',
      'नमस्ते *{{business_name}}*! जब कोई आपके जैसा बिज़नेस online ढूँढता है, तो website वाले बिज़नेस को पहले कॉल आता है।\n\nहम mobile पर अच्छी दिखने वाली आसान website बनाते हैं, जिसमें {{features}} हो।\n\nएक छोटा demo देखना चाहेंगे?\n\nमैसेज बंद करने के लिए STOP लिखें।',
    ],
    Professional: [
      'नमस्ते *{{business_name}}*,\n\nहमने देखा कि आपके बिज़नेस की अभी कोई website नहीं है। नए ग्राहक अक्सर पहले online जानकारी देखते हैं, और website से उनका भरोसा बढ़ता है।\n\nक्या हम आपके लिए एक free sample design भेजें?\n\nमैसेज बंद करने के लिए STOP लिखें।',
      'नमस्ते *{{business_name}}*,\n\nएक professional website से नए ग्राहक आपकी सेवाएँ देख सकते हैं और सीधे WhatsApp पर संपर्क कर सकते हैं।\n\nबिना किसी obligation के, हम आपके लिए एक free sample homepage बना सकते हैं। क्या आप देखना चाहेंगे?\n\nमैसेज बंद करने के लिए STOP लिखें।',
    ],
  },
  Gujarati: {
    Friendly: [
      'નમસ્તે *{{business_name}}*! 👋 મેં જોયું કે તમારી હજી કોઈ website નથી.\n\nઆજકાલ મોટાભાગના ગ્રાહકો પહેલા Google પર જુએ છે, પછી કૉલ કરે છે. એક સરળ website થી તેઓ તમારી સર્વિસ જોઈ શકશે અને સીધો WhatsApp પર મેસેજ કરી શકશે.\n\nશું હું તમારા માટે એક free sample design બનાવી આપું?\n\nમેસેજ બંધ કરવા STOP લખો.',
      'નમસ્તે *{{business_name}}*! કોઈ તમારા જેવો બિઝનેસ online શોધે ત્યારે website વાળા બિઝનેસને પહેલો કૉલ આવે છે.\n\nહું mobile પર સરસ દેખાય એવી સરળ website બનાવું છું, જેમાં {{features}} હોય.\n\nએક નાનો demo જોવો ગમશે?\n\nમેસેજ બંધ કરવા STOP લખો.',
    ],
    Professional: [
      'નમસ્તે *{{business_name}}*,\n\nમેં જોયું કે તમારા બિઝનેસની હજી કોઈ website નથી. નવા ગ્રાહકો ઘણીવાર પહેલા online માહિતી જુએ છે, અને website થી તેમનો વિશ્વાસ વધે છે.\n\nશું હું તમારા માટે એક free sample design મોકલું?\n\nમેસેજ બંધ કરવા STOP લખો.',
      'નમસ્તે *{{business_name}}*,\n\nએક professional website થી નવા ગ્રાહકો તમારી સેવાઓ જોઈ શકે છે અને સીધો WhatsApp પર સંપર્ક કરી શકે છે.\n\nકોઈ બંધન વગર, હું તમારા માટે એક free sample homepage બનાવી શકું. શું તમે જોવા માંગશો?\n\nમેસેજ બંધ કરવા STOP લખો.',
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

  public async getStudioDataset(auth: AuthUser): Promise<StudioDatasetResponse> {
    const [messages, templates, leads, activeAiProvider] = await Promise.all([
      MessageModel.find({ userId: auth.userId, workspaceId: auth.workspaceId })
        .sort({ updatedAt: -1 })
        .lean(),
      TemplateModel.find({ userId: auth.userId, workspaceId: auth.workspaceId })
        .sort({ updatedAt: -1 })
        .lean(),
      LeadModel.find({ userId: auth.userId, workspaceId: auth.workspaceId })
        .select({ _id: 1, name: 1, category: 1, city: 1, phone: 1 })
        .lean(),
      this.getAiProviderForAuth(auth),
    ]);

    const leadMap = new Map(leads.map((l) => [String(l._id), l]));

    const drafts: MessageDraft[] = messages.map((m) => {
      const lead = leadMap.get(m.leadId);
      return {
        id: String(m._id),
        leadId: m.leadId,
        businessName: lead?.name ?? 'Business',
        phone: lead?.phone ?? null,
        category: lead?.category ?? 'Other local businesses',
        city: lead?.city ?? '',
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
      };
    });

    const todayKey = new Date().toISOString().slice(0, 10);
    const usageAgg = await ApiUsageModel.aggregate<{ total: number }>([
      {
        $match: {
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          provider: 'gemini',
          dateKey: todayKey,
        },
      },
      { $group: { _id: null, total: { $sum: '$requestCount' } } },
    ]);
    const usedToday = usageAgg[0]?.total ?? 0;

    return {
      drafts,
      templates: templates.map((t) => ({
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

    if (payload.body !== undefined) existing.body = payload.body;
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
