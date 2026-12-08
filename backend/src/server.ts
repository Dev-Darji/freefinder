import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { CampaignJobScheduler } from './jobs/campaignQueue.js';
import { CampaignService } from './services/campaigns/campaign.service.js';

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();
  } catch (err) {
    logger.error(
      { err },
      'Failed to connect to MongoDB. Ensure MONGODB_URI is running and reachable.',
    );
    process.exit(1);
  }

  const campaignService = new CampaignService();
  const scheduler = new CampaignJobScheduler();
  scheduler.initIfRedisConfigured(campaignService);

  const app = createApp({ campaignService });
  app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Backend API server listening');
  });
}

void bootstrap();
