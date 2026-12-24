import { AUTOPILOT_CITIES } from '@lead-finder/shared';
import type {
  AuthUser,
  AutopilotPlan,
  AutopilotRequest,
  AutopilotResponse,
  SaveAutopilotPlanRequest,
} from '@lead-finder/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../../middleware/errorHandler.js';
import { AutopilotPlanModel } from '../../models/Autopilot.model.js';
import type { AutopilotPlanAttrs } from '../../models/Autopilot.model.js';
import { LeadModel } from '../../models/Lead.model.js';
import type { DiscoveryService } from '../business/discovery.service.js';
import type { StudioService } from '../studio/studio.service.js';

const MAX_DAILY_FAILURES = 3;

/** Date and hour in India, where the daily run time is set. */
export function indiaClock(now: Date): { date: string; hour: number } {
  const shifted = new Date(now.getTime() + 330 * 60_000).toISOString();
  return { date: shifted.slice(0, 10), hour: Number(shifted.slice(11, 13)) };
}

function toPlanDto(doc: AutopilotPlanAttrs): AutopilotPlan {
  return {
    enabled: doc.enabled,
    hour: doc.hour,
    city: doc.city,
    category: doc.category,
    target: doc.target,
    language: doc.language,
    tone: doc.tone,
    otherCities: doc.otherCities,
    lastRunAt: doc.lastRunAt ? doc.lastRunAt.toISOString() : null,
    lastMessagesReady: doc.lastMessagesReady,
    lastError: doc.lastError,
  };
}

/**
 * One press: find businesses with a phone and no website, save them as leads and prepare
 * a message for each. It never sends anything. The run finishes on the server even if the
 * browser tab is closed.
 */
export class AutopilotService {
  /** Workspaces with a run in progress, so a double press cannot search twice. */
  private readonly running = new Set<string>();

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly studio: StudioService,
  ) {}

  public async run(auth: AuthUser, request: AutopilotRequest): Promise<AutopilotResponse> {
    const key = `${auth.userId}:${auth.workspaceId}`;
    if (this.running.has(key)) {
      throw new AppError(409, 'AUTOPILOT_RUNNING', 'Autopilot is already running. Please wait.');
    }
    this.running.add(key);
    try {
      return await this.execute(auth, request);
    } finally {
      this.running.delete(key);
    }
  }

  private async execute(auth: AuthUser, request: AutopilotRequest): Promise<AutopilotResponse> {
    const home = request.city.toLowerCase();
    const others = request.otherCities
      ? AUTOPILOT_CITIES.filter((c) => !home.includes(c.toLowerCase()))
      : [];
    const { items, ...stats } = await this.discovery.explore(auth, {
      locations: [request.city, ...others],
      category: request.category,
      target: request.target,
    });

    const { savedPlaceIds } = await this.discovery.saveDiscoveredLeads(auth, { items });
    const leads = await LeadModel.find(
      {
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        placeId: { $in: savedPlaceIds },
      },
      { _id: 1 },
    ).lean();
    const messagesReady = await this.studio.prepareDraftsFromCommon(
      auth,
      leads.map((l) => String(l._id)),
      { language: request.language, tone: request.tone },
    );

    return { ...stats, leadsSaved: savedPlaceIds.length, messagesReady };
  }

  public async getPlan(auth: AuthUser): Promise<{ plan: AutopilotPlan | null }> {
    const doc = await AutopilotPlanModel.findOne({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    }).lean();
    return { plan: doc ? toPlanDto(doc) : null };
  }

  public async savePlan(
    auth: AuthUser,
    request: SaveAutopilotPlanRequest,
    now = new Date(),
  ): Promise<{ plan: AutopilotPlan | null }> {
    const clock = indiaClock(now);
    const doc = await AutopilotPlanModel.findOneAndUpdate(
      { userId: auth.userId, workspaceId: auth.workspaceId },
      {
        $set: {
          ...request,
          failuresToday: 0,
          lastError: null,
          // Today's time already passed: start tomorrow instead of right now.
          ...(clock.hour >= request.hour ? { lastRunDate: clock.date } : {}),
        },
      },
      { upsert: true, new: true },
    ).lean();
    return { plan: toPlanDto(doc) };
  }

  /** Runs every daily plan that is due. Safe to call often and from several servers. */
  public async runDuePlans(now = new Date()): Promise<number> {
    const clock = indiaClock(now);
    let completed = 0;
    for (;;) {
      // Claiming and marking happen in one step, so a plan cannot be picked up twice.
      const plan = await AutopilotPlanModel.findOneAndUpdate(
        { enabled: true, hour: { $lte: clock.hour }, lastRunDate: { $ne: clock.date } },
        { $set: { lastRunDate: clock.date, lastRunAt: now } },
        { new: true },
      ).lean();
      if (!plan) return completed;

      try {
        const result = await this.run(
          {
            userId: plan.userId,
            workspaceId: plan.workspaceId,
            email: env.WORKSPACE_ADMIN_EMAIL,
            name: env.WORKSPACE_ADMIN_NAME,
            role: 'owner',
          },
          plan,
        );
        await AutopilotPlanModel.updateOne(
          { _id: plan._id },
          {
            $set: { lastMessagesReady: result.messagesReady, lastError: null, failuresToday: 0 },
          },
        );
        completed += 1;
      } catch (err) {
        logger.error({ err }, 'Daily autopilot run failed');
        const failures = plan.failuresToday + 1;
        const retry = failures < MAX_DAILY_FAILURES;
        await AutopilotPlanModel.updateOne(
          { _id: plan._id },
          {
            $set: {
              lastError: err instanceof Error ? err.message : 'The daily run failed.',
              failuresToday: retry ? failures : 0,
              // Released for the next check, unless it keeps failing today.
              ...(retry ? { lastRunDate: '' } : {}),
            },
          },
        );
        return completed;
      }
    }
  }
}
