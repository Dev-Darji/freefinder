import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { createAnalyticsRouter, createDashboardRouter } from './routes/analytics.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createAutopilotRouter } from './routes/autopilot.routes.js';
import { createCampaignsRouter } from './routes/campaigns.routes.js';
import { createDiscoveryRouter } from './routes/discovery.routes.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createLeadsRouter } from './routes/leads.routes.js';
import { createSettingsRouter } from './routes/settings.routes.js';
import { createStudioRouter } from './routes/studio.routes.js';
import { AnalyticsService } from './services/analytics/analytics.service.js';
import { AutopilotService } from './services/autopilot/autopilot.service.js';
import { DiscoveryService } from './services/business/discovery.service.js';
import { CampaignService } from './services/campaigns/campaign.service.js';
import { LeadService } from './services/leads/lead.service.js';
import { SettingsService } from './services/settings/settings.service.js';
import { StudioService } from './services/studio/studio.service.js';
import {
  createWhatsAppWebhookRouter,
  type WebhookPersistenceAdapter,
} from './webhooks/whatsapp.webhook.js';

export interface AppDependencies {
  discoveryService?: DiscoveryService;
  leadService?: LeadService;
  studioService?: StudioService;
  campaignService?: CampaignService;
  analyticsService?: AnalyticsService;
  settingsService?: SettingsService;
  autopilotService?: AutopilotService;
  webhookPersistence?: WebhookPersistenceAdapter;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  // Render puts one proxy hop in front, so its address must not stand in for every visitor.
  if (env.NODE_ENV === 'production' || process.env.RENDER) app.set('trust proxy', 1);

  const discoveryService = deps.discoveryService ?? new DiscoveryService();
  const leadService = deps.leadService ?? new LeadService();
  const studioService = deps.studioService ?? new StudioService();
  const campaignService = deps.campaignService ?? new CampaignService();
  const analyticsService = deps.analyticsService ?? new AnalyticsService();
  const settingsService = deps.settingsService ?? new SettingsService();
  const autopilotService =
    deps.autopilotService ?? new AutopilotService(discoveryService, studioService);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        Reflect.set(req, 'rawBody', buf);
      },
    }),
  );
  app.use(cookieParser());
  app.use(
    pinoHttp({
      logger,
    }),
  );
  // Before the rate limiter: keep-alive pings must never get a 429 or use up the API budget.
  app.use('/api/health', createHealthRouter());
  app.use('/api', apiRateLimiter);

  app.use('/api/auth', createAuthRouter());
  app.use('/api/discovery', createDiscoveryRouter(discoveryService));
  app.use('/api/leads', createLeadsRouter(leadService));
  app.use('/api/studio', createStudioRouter(studioService));
  app.use('/api/autopilot', createAutopilotRouter(autopilotService));
  app.use('/api/campaigns', createCampaignsRouter(campaignService));
  app.use('/api/dashboard', createDashboardRouter(analyticsService));
  app.use('/api/analytics', createAnalyticsRouter(analyticsService));
  app.use('/api/settings', createSettingsRouter(settingsService));
  app.use('/api/webhooks/whatsapp', createWhatsAppWebhookRouter(deps.webhookPersistence));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
