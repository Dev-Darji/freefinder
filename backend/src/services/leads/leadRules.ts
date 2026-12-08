import { LEAD_STATUS_TRANSITIONS } from '@lead-finder/shared';
import type { ConsentBasis, Eligibility, LeadStatus } from '@lead-finder/shared';
import { AppError } from '../../middleware/errorHandler.js';

export function isValidLeadStatusTransition(fromStatus: LeadStatus, toStatus: LeadStatus): boolean {
  if (fromStatus === toStatus) return true;
  return LEAD_STATUS_TRANSITIONS[fromStatus].includes(toStatus);
}

export function assertValidLeadStatusTransition(
  fromStatus: LeadStatus,
  toStatus: LeadStatus,
): void {
  if (!isValidLeadStatusTransition(fromStatus, toStatus)) {
    throw new AppError(
      400,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition lead status directly from "${fromStatus}" to "${toStatus}".`,
    );
  }
}

export function resolveEligibilityForConsent(params: {
  currentEligibility: Eligibility;
  phone: string | null;
  basis: ConsentBasis;
  action: 'opt_in' | 'opt_out';
}): Eligibility {
  if (params.action === 'opt_out') {
    return 'OPTED_OUT';
  }
  if (!params.phone) {
    return 'NO_PHONE';
  }
  if (params.currentEligibility === 'OPTED_OUT') {
    throw new AppError(
      400,
      'LEAD_OPTED_OUT',
      'Lead has opted out and cannot be re-marked Eligible automatically.',
    );
  }
  if (params.basis === 'none') {
    return 'NEEDS_CONSENT';
  }
  return 'ELIGIBLE';
}

export function evaluateOutreachExclusions(params: {
  eligibility: Eligibility;
  leadStatus: LeadStatus;
  lastContactedAt: string | null;
  excludeRecentlyContactedDays: number;
  now?: Date;
}): { eligible: boolean; reason: string | null } {
  if (params.eligibility === 'OPTED_OUT' || params.leadStatus === 'Opted Out') {
    return { eligible: false, reason: 'Opted out — must never be contacted.' };
  }
  if (params.eligibility === 'NO_PHONE') {
    return { eligible: false, reason: 'Missing or invalid phone number.' };
  }
  if (params.eligibility !== 'ELIGIBLE') {
    return {
      eligible: false,
      reason: 'No valid opt-in recorded. Public phone number is not outreach consent.',
    };
  }

  if (params.lastContactedAt) {
    const contactedMs = new Date(params.lastContactedAt).getTime();
    const nowMs = (params.now ?? new Date()).getTime();
    const diffDays = (nowMs - contactedMs) / (24 * 60 * 60 * 1000);
    if (Number.isFinite(diffDays) && diffDays < params.excludeRecentlyContactedDays) {
      return {
        eligible: false,
        reason: `Contacted recently (${Math.floor(diffDays)}d ago; exclusion window is ${params.excludeRecentlyContactedDays}d).`,
      };
    }
  }

  return { eligible: true, reason: null };
}
