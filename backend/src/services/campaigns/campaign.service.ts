import type {
  AuthUser,
  Campaign,
  CampaignRecipient,
  CreateCampaignRequest,
} from '@lead-finder/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { AuditLogModel } from '../../models/AuditLog.model.js';
import { CampaignModel, type CampaignDocumentAttrs } from '../../models/Campaign.model.js';
import { LeadModel } from '../../models/Lead.model.js';
import { MessageModel } from '../../models/Message.model.js';
import { evaluateOutreachExclusions } from '../leads/leadRules.js';
import { resolveWorkspaceCredentials } from '../settings/settings.service.js';
import { WhatsAppCloudService } from '../whatsapp/whatsappCloud.service.js';

function mapCampaignDoc(doc: CampaignDocumentAttrs & { _id: unknown }): Campaign {
  return {
    id: String(doc._id),
    userId: doc.userId,
    workspaceId: doc.workspaceId,
    name: doc.name,
    description: doc.description,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    scheduledFor: doc.scheduledFor,
    dailyLimit: doc.dailyLimit,
    sendingWindowStart: doc.sendingWindowStart,
    sendingWindowEnd: doc.sendingWindowEnd,
    timezone: doc.timezone,
    counts: doc.counts,
    deliveryOverTime: doc.deliveryOverTime,
    recipients: doc.recipients,
    activityLog: doc.activityLog,
  };
}

export function isWithinSendingWindow(
  startHHMM: string,
  endHHMM: string,
  now: Date = new Date(),
): boolean {
  const [sh = 0, sm = 0] = startHHMM.split(':').map(Number);
  const [eh = 23, em = 59] = endHHMM.split(':').map(Number);
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  return currentMins >= startMins && currentMins <= endMins;
}

export class CampaignService {
  private readonly whatsapp: WhatsAppCloudService;
  private readonly hasExplicitWhatsApp: boolean;
  private readonly dispatchedIdempotencyKeys: Set<string> = new Set();

  constructor(whatsapp?: WhatsAppCloudService) {
    this.hasExplicitWhatsApp = Boolean(whatsapp);
    this.whatsapp = whatsapp ?? new WhatsAppCloudService();
  }

  private async getWhatsAppForAuth(auth: AuthUser): Promise<WhatsAppCloudService> {
    if (this.hasExplicitWhatsApp) {
      return this.whatsapp;
    }
    const creds = await resolveWorkspaceCredentials(auth);
    return new WhatsAppCloudService({
      phoneNumberId: creds.whatsappPhoneNumberId,
      accessToken: creds.whatsappAccessToken,
    });
  }

  public async listCampaigns(auth: AuthUser): Promise<Campaign[]> {
    const docs = await CampaignModel.find({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    })
      .sort({ createdAt: -1 })
      .lean();
    return docs.map(mapCampaignDoc);
  }

  public async getCampaignById(auth: AuthUser, id: string): Promise<Campaign> {
    const doc = await CampaignModel.findOne({
      _id: id,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    }).lean();
    if (!doc) {
      throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    }
    return mapCampaignDoc(doc);
  }

  public async createCampaign(
    auth: AuthUser,
    payload: CreateCampaignRequest,
    excludeContactedDays = 60,
  ): Promise<Campaign> {
    const [leads, messages] = await Promise.all([
      LeadModel.find({
        _id: { $in: payload.selectedLeadIds },
        userId: auth.userId,
        workspaceId: auth.workspaceId,
      }).lean(),
      MessageModel.find({
        leadId: { $in: payload.selectedLeadIds },
        userId: auth.userId,
        workspaceId: auth.workspaceId,
      }).lean(),
    ]);

    const messageByLeadId = new Map(messages.map((m) => [m.leadId, m]));
    const recipients: CampaignRecipient[] = [];
    let eligibleCount = 0;
    let ineligibleCount = 0;
    let pendingApprovalCount = 0;
    let scheduledCount = 0;

    for (const lead of leads) {
      const leadId = String(lead._id);
      const check = evaluateOutreachExclusions({
        eligibility: lead.eligibility,
        leadStatus: lead.leadStatus,
        lastContactedAt: lead.lastContactedAt,
        excludeRecentlyContactedDays: excludeContactedDays,
      });

      const msg = messageByLeadId.get(leadId);
      const isApproved = msg?.approvalStatus === 'approved';

      if (check.eligible) {
        eligibleCount += 1;
        if (isApproved) scheduledCount += 1;
        else pendingApprovalCount += 1;
      } else {
        ineligibleCount += 1;
      }

      recipients.push({
        id: `rec-${leadId}-${Date.now()}`,
        leadId,
        businessName: lead.name,
        city: lead.city,
        category: lead.category,
        phone: lead.phone,
        eligibility: lead.eligibility,
        ineligibleReason: check.reason,
        approvalStatus: msg?.approvalStatus ?? 'pending_generation',
        deliveryStatus: check.eligible && isApproved ? 'scheduled' : 'pending',
        messagePreview:
          msg?.body ??
          (check.eligible ? 'Pending message generation.' : 'Blocked due to eligibility rules.'),
        sentAt: null,
        deliveredAt: null,
        errorReason: check.reason,
      });
    }

    const initialStatus = payload.sendMode === 'now' ? 'Running' : 'Scheduled';
    const created = await CampaignModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      name: payload.name,
      description: payload.description,
      status: initialStatus,
      scheduledFor: payload.sendMode === 'later' ? payload.scheduledFor : null,
      dailyLimit: payload.dailyLimit,
      sendingWindowStart: payload.sendingWindowStart,
      sendingWindowEnd: payload.sendingWindowEnd,
      timezone: payload.timezone,
      counts: {
        selected: recipients.length,
        eligible: eligibleCount,
        ineligible: ineligibleCount,
        pendingApproval: pendingApprovalCount,
        scheduled: scheduledCount,
        sent: 0,
        delivered: 0,
        failed: 0,
        replies: 0,
        interested: 0,
        optOuts: 0,
      },
      deliveryOverTime: [],
      recipients,
      activityLog: [
        {
          id: `ca-${Date.now()}`,
          campaignId: 'pending',
          campaignName: payload.name,
          action: initialStatus === 'Running' ? 'Campaign started' : 'Campaign scheduled',
          detail: `${eligibleCount} eligible leads queued (${ineligibleCount} excluded with policy reasons).`,
          timestamp: new Date().toISOString(),
          type: 'info',
        },
      ],
    });

    await AuditLogModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      action: 'campaign.created',
      targetType: 'campaign',
      targetId: String(created._id),
      summary: `Created campaign "${created.name}" (${eligibleCount} eligible)`,
      metadata: { eligibleCount, ineligibleCount },
    });

    return mapCampaignDoc(created.toObject());
  }

  public async setCampaignState(
    auth: AuthUser,
    id: string,
    action: 'pause' | 'resume' | 'cancel',
  ): Promise<Campaign> {
    const doc = await CampaignModel.findOne({
      _id: id,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });
    if (!doc) {
      throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    }

    if (doc.status === 'Cancelled' || doc.status === 'Completed') {
      throw new AppError(400, 'CAMPAIGN_FINALIZED', `Cannot ${action} a ${doc.status} campaign.`);
    }

    const nextStatus =
      action === 'pause' ? 'Paused' : action === 'resume' ? 'Running' : 'Cancelled';
    doc.status = nextStatus;
    doc.activityLog.unshift({
      id: `ca-${Date.now()}`,
      campaignId: String(doc._id),
      campaignName: doc.name,
      action: `Campaign ${action}d`,
      detail: `Status updated to ${nextStatus} by ${auth.name}.`,
      timestamp: new Date().toISOString(),
      type: action === 'cancel' ? 'danger' : action === 'pause' ? 'warning' : 'success',
    });
    await doc.save();

    await AuditLogModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      action:
        action === 'pause'
          ? 'campaign.paused'
          : action === 'resume'
            ? 'campaign.resumed'
            : 'campaign.cancelled',
      targetType: 'campaign',
      targetId: String(doc._id),
      summary: `Campaign ${doc.name} -> ${nextStatus}`,
      metadata: { nextStatus },
    });

    return mapCampaignDoc(doc.toObject());
  }

  public async dispatchNextBatch(
    auth: AuthUser,
    campaignId: string,
    options?: { ignoreWindow?: boolean; templateName?: string; languageCode?: string },
  ): Promise<{ sentCount: number; failedCount: number; skippedReason: string | null }> {
    const doc = await CampaignModel.findOne({
      _id: campaignId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });
    if (!doc) {
      throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    }

    if (doc.status !== 'Running') {
      return { sentCount: 0, failedCount: 0, skippedReason: `Campaign is ${doc.status}` };
    }

    if (
      !options?.ignoreWindow &&
      !isWithinSendingWindow(doc.sendingWindowStart, doc.sendingWindowEnd)
    ) {
      return { sentCount: 0, failedCount: 0, skippedReason: 'Outside configured sending window' };
    }

    let sentThisBatch = 0;
    let failedThisBatch = 0;
    const remainingDailyAllowance = Math.max(0, doc.dailyLimit - doc.counts.sent);
    if (remainingDailyAllowance === 0) {
      return { sentCount: 0, failedCount: 0, skippedReason: 'Daily send limit reached' };
    }

    const whatsappClient = await this.getWhatsAppForAuth(auth);

    for (const recipient of doc.recipients) {
      if (sentThisBatch + failedThisBatch >= remainingDailyAllowance) break;
      if (
        recipient.eligibility !== 'ELIGIBLE' ||
        recipient.approvalStatus !== 'approved' ||
        recipient.deliveryStatus !== 'scheduled'
      ) {
        continue;
      }

      const idempotencyKey = `${String(doc._id)}:${recipient.leadId}`;
      if (this.dispatchedIdempotencyKeys.has(idempotencyKey)) {
        continue;
      }
      this.dispatchedIdempotencyKeys.add(idempotencyKey);

      try {
        await whatsappClient.sendTemplateMessage({
          toPhone: recipient.phone ?? '',
          templateName: options?.templateName ?? 'local_biz_intro_en_v1',
          languageCode: options?.languageCode ?? 'en',
          bodyParameters: [recipient.businessName, recipient.city],
          idempotencyKey,
          userId: auth.userId,
          workspaceId: auth.workspaceId,
        });

        const nowIso = new Date().toISOString();
        recipient.deliveryStatus = 'sent';
        recipient.sentAt = nowIso;
        doc.counts.sent += 1;
        doc.counts.scheduled = Math.max(0, doc.counts.scheduled - 1);
        sentThisBatch += 1;

        await LeadModel.updateOne(
          { _id: recipient.leadId },
          { $set: { leadStatus: 'Contacted', lastContactedAt: nowIso } },
        );
      } catch (err) {
        recipient.deliveryStatus = 'failed';
        recipient.errorReason = err instanceof Error ? err.message : 'WhatsApp send failed';
        doc.counts.failed += 1;
        doc.counts.scheduled = Math.max(0, doc.counts.scheduled - 1);
        failedThisBatch += 1;
      }
    }

    if (doc.counts.scheduled === 0 && doc.counts.pendingApproval === 0) {
      doc.status = 'Completed';
    }

    await doc.save();
    return { sentCount: sentThisBatch, failedCount: failedThisBatch, skippedReason: null };
  }
}
