import type {
  AnalyticsOverview,
  AuthUser,
  CampaignActivity,
  DashboardSummary,
  LeadStatus,
  WebsiteStatus,
} from '@lead-finder/shared';
import { LeadStatusValues, WebsiteStatusValues } from '@lead-finder/shared';
import { CampaignModel } from '../../models/Campaign.model.js';
import { LeadModel } from '../../models/Lead.model.js';
import { MessageModel } from '../../models/Message.model.js';
import { SearchModel } from '../../models/Search.model.js';

interface CachedAnalyticsEntry {
  expiresAt: number;
  data: AnalyticsOverview;
}

export class AnalyticsService {
  private readonly cache = new Map<string, CachedAnalyticsEntry>();
  private readonly cacheTtlMs = 30_000;

  public async getDashboardSummary(auth: AuthUser): Promise<DashboardSummary> {
    const scope = { userId: auth.userId, workspaceId: auth.workspaceId };

    const [
      leadStatusAgg,
      websiteStatusAgg,
      messagesGenerated,
      awaitingApprovalCount,
      recentSearchesDocs,
      campaignsDocs,
    ] = await Promise.all([
      LeadModel.aggregate<{ _id: LeadStatus; count: number }>([
        { $match: scope },
        { $group: { _id: '$leadStatus', count: { $sum: 1 } } },
      ]),
      LeadModel.aggregate<{ _id: WebsiteStatus; count: number }>([
        { $match: scope },
        { $group: { _id: '$websiteStatus', count: { $sum: 1 } } },
      ]),
      MessageModel.countDocuments(scope),
      MessageModel.countDocuments({ ...scope, approvalStatus: 'awaiting_approval' }),
      SearchModel.find(scope).sort({ createdAt: -1 }).limit(5).lean(),
      CampaignModel.find(scope).sort({ updatedAt: -1 }).limit(5).lean(),
    ]);

    const statusCountMap = new Map<LeadStatus, number>(
      leadStatusAgg.map((entry) => [entry._id, entry.count]),
    );
    const websiteCountMap = new Map<WebsiteStatus, number>(
      websiteStatusAgg.map((entry) => [entry._id, entry.count]),
    );

    const discovered = Array.from(statusCountMap.values()).reduce((a, b) => a + b, 0);
    const withoutWebsites = websiteCountMap.get('NO_WEBSITE_DETECTED') ?? 0;
    const withWebsites = websiteCountMap.get('WEBSITE_AVAILABLE') ?? 0;
    const verified = discovered - (statusCountMap.get('New') ?? 0);
    const selected = statusCountMap.get('Selected') ?? 0;
    const contacted = statusCountMap.get('Contacted') ?? 0;
    const replied = statusCountMap.get('Replied') ?? 0;
    const interested = statusCountMap.get('Interested') ?? 0;
    const converted = statusCountMap.get('Converted') ?? 0;
    const messagesSent = campaignsDocs.reduce((acc, c) => acc + c.counts.sent, 0);

    const statusSummary = LeadStatusValues.filter((s) => (statusCountMap.get(s) ?? 0) > 0).map(
      (status) => ({
        status,
        count: statusCountMap.get(status) ?? 0,
      }),
    );

    const campaignActivity: CampaignActivity[] = campaignsDocs
      .flatMap((c) => c.activityLog)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 8);

    return {
      stats: {
        discovered,
        withoutWebsites,
        withWebsites,
        verified: Math.max(0, verified),
        selected,
        messagesGenerated,
        messagesSent,
        interested,
        converted,
      },
      funnel: [
        { stage: 'New', count: discovered },
        { stage: 'Verified', count: Math.max(0, verified) },
        { stage: 'Contacted', count: contacted + replied + interested + converted },
        { stage: 'Replied', count: replied + interested + converted },
        { stage: 'Interested', count: interested + converted },
        { stage: 'Converted', count: converted },
      ],
      statusSummary,
      recentSearches: recentSearchesDocs.map((s) => ({
        id: String(s._id),
        city: s.city,
        category: s.category,
        radiusKm: s.radiusKm,
        resultCount: s.totalFound,
        withoutWebsiteCount: s.withoutWebsiteCount,
        searchedAt: s.createdAt.toISOString(),
      })),
      campaignActivity,
      awaitingApprovalCount,
    };
  }

  public async getAnalyticsOverview(
    auth: AuthUser,
    dateRange: { days: number; from?: string; to?: string },
  ): Promise<AnalyticsOverview> {
    const cacheKey = `${auth.userId}:${auth.workspaceId}:${dateRange.days}:${dateRange.from ?? ''}:${dateRange.to ?? ''}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const fromDate = dateRange.from
      ? new Date(dateRange.from)
      : new Date(Date.now() - dateRange.days * 24 * 60 * 60 * 1000);
    const toDate = dateRange.to ? new Date(dateRange.to) : new Date();

    const scope = {
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      createdAt: { $gte: fromDate, $lte: toDate },
    };

    const [byCityAgg, byCategoryAgg, websiteSplitAgg, campaigns] = await Promise.all([
      LeadModel.aggregate<{ _id: string; total: number; withoutWebsite: number }>([
        { $match: scope },
        {
          $group: {
            _id: '$city',
            total: { $sum: 1 },
            withoutWebsite: {
              $sum: { $cond: [{ $eq: ['$websiteStatus', 'NO_WEBSITE_DETECTED'] }, 1, 0] },
            },
          },
        },
        { $sort: { total: -1 } },
        { $limit: 10 },
      ]),
      LeadModel.aggregate<{ _id: string; total: number; withoutWebsite: number }>([
        { $match: scope },
        {
          $group: {
            _id: '$category',
            total: { $sum: 1 },
            withoutWebsite: {
              $sum: { $cond: [{ $eq: ['$websiteStatus', 'NO_WEBSITE_DETECTED'] }, 1, 0] },
            },
          },
        },
        { $sort: { total: -1 } },
        { $limit: 10 },
      ]),
      LeadModel.aggregate<{ _id: WebsiteStatus; count: number }>([
        { $match: scope },
        { $group: { _id: '$websiteStatus', count: { $sum: 1 } } },
      ]),
      CampaignModel.find({ userId: auth.userId, workspaceId: auth.workspaceId })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    const websiteMap = new Map(websiteSplitAgg.map((w) => [w._id, w.count]));
    const summary = await this.getDashboardSummary(auth);

    const overview: AnalyticsOverview = {
      byCity: byCityAgg.map((c) => ({
        city: c._id,
        total: c.total,
        withoutWebsite: c.withoutWebsite,
      })),
      byCategory: byCategoryAgg.map((c) => ({
        category: c._id,
        total: c.total,
        withoutWebsite: c.withoutWebsite,
      })),
      websiteStatusSplit: WebsiteStatusValues.map((status) => ({
        status,
        count: websiteMap.get(status) ?? 0,
      })),
      campaignPerformance: campaigns.map((c) => ({
        campaignName: c.name,
        sent: c.counts.sent,
        delivered: c.counts.delivered,
        replied: c.counts.replies,
        interested: c.counts.interested,
      })),
      ratesOverTime: campaigns.slice(0, 6).map((c) => {
        const deliveryRate =
          c.counts.sent > 0 ? Math.round((c.counts.delivered / c.counts.sent) * 100) : 0;
        const responseRate =
          c.counts.sent > 0 ? Math.round((c.counts.replies / c.counts.sent) * 100) : 0;
        return {
          date: c.createdAt.toISOString().slice(0, 10),
          deliveryRate,
          responseRate,
        };
      }),
      conversionFunnel: [
        { stage: 'Discovered', count: summary.stats.discovered },
        { stage: 'No Website', count: summary.stats.withoutWebsites },
        { stage: 'Verified', count: summary.stats.verified },
        { stage: 'Contacted', count: summary.stats.messagesSent },
        { stage: 'Interested', count: summary.stats.interested },
        { stage: 'Converted', count: summary.stats.converted },
      ],
    };

    this.cache.set(cacheKey, {
      expiresAt: Date.now() + this.cacheTtlMs,
      data: overview,
    });

    return overview;
  }
}
