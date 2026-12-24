import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startAutopilotScheduler } from './jobs/autopilotScheduler.js';
import { CampaignJobScheduler } from './jobs/campaignQueue.js';
import { AutopilotService } from './services/autopilot/autopilot.service.js';
import { DiscoveryService } from './services/business/discovery.service.js';
import { CampaignService } from './services/campaigns/campaign.service.js';
import { StudioService } from './services/studio/studio.service.js';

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

  const discoveryService = new DiscoveryService();
  const studioService = new StudioService();
  const autopilotService = new AutopilotService(discoveryService, studioService);

  const app = createApp({ campaignService, discoveryService, studioService, autopilotService });
  app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Backend API server listening');
    startAutopilotScheduler(autopilotService);
  });
}

void bootstrap();
