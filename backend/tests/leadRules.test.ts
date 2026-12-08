import { describe, expect, it } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import {
  assertValidLeadStatusTransition,
  evaluateOutreachExclusions,
  isValidLeadStatusTransition,
  resolveEligibilityForConsent,
} from '../src/services/leads/leadRules.js';

describe('Lead status transition map and eligibility rules', () => {
  it('allows valid transitions and blocks invalid status jumps', () => {
    expect(isValidLeadStatusTransition('New', 'Verified')).toBe(true);
    expect(isValidLeadStatusTransition('Verified', 'Selected')).toBe(true);
    expect(isValidLeadStatusTransition('Contacted', 'Interested')).toBe(true);
    expect(isValidLeadStatusTransition('New', 'Converted')).toBe(false);
    expect(isValidLeadStatusTransition('Opted Out', 'Contacted')).toBe(false);

    expect(() => assertValidLeadStatusTransition('New', 'Converted')).toThrow(AppError);
  });

  it('enforces strict consent rules and blocks re-enabling opted-out leads', () => {
    expect(
      resolveEligibilityForConsent({
        currentEligibility: 'NEEDS_CONSENT',
        phone: '+91 98250 11223',
        basis: 'inbound_enquiry',
        action: 'opt_in',
      }),
    ).toBe('ELIGIBLE');

    expect(
      resolveEligibilityForConsent({
        currentEligibility: 'NEEDS_CONSENT',
        phone: null,
        basis: 'inbound_enquiry',
        action: 'opt_in',
      }),
    ).toBe('NO_PHONE');

    expect(() =>
      resolveEligibilityForConsent({
        currentEligibility: 'OPTED_OUT',
        phone: '+91 98250 11223',
        basis: 'inbound_message',
        action: 'opt_in',
      }),
    ).toThrow(AppError);
  });

  it('excludes opted-out, unconsented, missing-phone, and recently contacted leads', () => {
    const now = new Date('2026-12-08T10:00:00Z');

    expect(
      evaluateOutreachExclusions({
        eligibility: 'OPTED_OUT',
        leadStatus: 'Opted Out',
        lastContactedAt: null,
        excludeRecentlyContactedDays: 60,
        now,
      }).eligible,
    ).toBe(false);

    expect(
      evaluateOutreachExclusions({
        eligibility: 'NEEDS_CONSENT',
        leadStatus: 'Verified',
        lastContactedAt: null,
        excludeRecentlyContactedDays: 60,
        now,
      }).eligible,
    ).toBe(false);

    const recent = evaluateOutreachExclusions({
      eligibility: 'ELIGIBLE',
      leadStatus: 'Contacted',
      lastContactedAt: '2026-12-01T10:00:00Z',
      excludeRecentlyContactedDays: 30,
      now,
    });
    expect(recent.eligible).toBe(false);
    expect(recent.reason).toContain('Contacted recently');

    const ok = evaluateOutreachExclusions({
      eligibility: 'ELIGIBLE',
      leadStatus: 'Eligible for Outreach',
      lastContactedAt: '2026-09-01T10:00:00Z',
      excludeRecentlyContactedDays: 30,
      now,
    });
    expect(ok.eligible).toBe(true);
  });
});
