import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import type { AuthUser } from '@lead-finder/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { CampaignService } from '../services/campaigns/campaign.service.js';

export interface CampaignDispatchJobData {
  auth: AuthUser;
  campaignId: string;
}

export class CampaignJobScheduler {
  private queue: Queue<CampaignDispatchJobData> | null = null;
  private worker: Worker<CampaignDispatchJobData> | null = null;
  private connection: Redis | null = null;

  public initIfRedisConfigured(campaignService: CampaignService): boolean {
    if (!env.REDIS_URL || env.REDIS_URL.trim().length === 0) {
      logger.info('REDIS_URL not set; campaign scheduler running in local on-demand mode.');
      return false;
    }

    this.connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
    this.queue = new Queue<CampaignDispatchJobData>('campaign-dispatch', {
      connection: this.connection,
    });
    this.worker = new Worker<CampaignDispatchJobData>(
      'campaign-dispatch',
      async (job) => {
        await campaignService.dispatchNextBatch(job.data.auth, job.data.campaignId);
      },
      { connection: this.connection, concurrency: 2 },
    );
    return true;
  }

  public async enqueueDispatch(
    data: CampaignDispatchJobData,
    delayMs = 0,
  ): Promise<{ queuedInRedis: boolean }> {
    if (!this.queue) {
      return { queuedInRedis: false };
    }
    await this.queue.add('dispatch-batch', data, {
      delay: delayMs,
      jobId: `dispatch-${data.campaignId}-${Date.now()}`,
      removeOnComplete: true,
    });
    return { queuedInRedis: true };
  }

  public async close(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    await this.connection?.quit();
  }
}
