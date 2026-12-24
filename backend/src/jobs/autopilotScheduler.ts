import { logger } from '../config/logger.js';
import type { AutopilotService } from '../services/autopilot/autopilot.service.js';

const CHECK_INTERVAL_MS = 5 * 60_000;

/**
 * Checks every few minutes for a due daily run. A server that was asleep at the set time
 * catches up on its first check after waking.
 */
export function startAutopilotScheduler(autopilot: AutopilotService): void {
  let checking = false;
  const check = async () => {
    if (checking) return;
    checking = true;
    try {
      await autopilot.runDuePlans();
    } catch (err) {
      logger.error({ err }, 'Autopilot schedule check failed');
    } finally {
      checking = false;
    }
  };
  setInterval(() => void check(), CHECK_INTERVAL_MS).unref();
  void check();
}
