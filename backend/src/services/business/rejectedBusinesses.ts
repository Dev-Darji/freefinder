import type { AuthUser } from '@lead-finder/shared';
import { RejectedBusinessModel } from '../../models/RejectedBusiness.model.js';
import type { ExistingLeadIdentity } from './deduplication.js';

/** Remembers removed businesses so no later search brings them back. */
export async function rememberRejected(
  auth: AuthUser,
  businesses: readonly ExistingLeadIdentity[],
): Promise<void> {
  if (businesses.length === 0) return;
  await RejectedBusinessModel.bulkWrite(
    businesses.map(({ placeId, normalizedPhone, normalizedName }) => ({
      updateOne: {
        filter: { userId: auth.userId, workspaceId: auth.workspaceId, placeId },
        update: { $set: { normalizedPhone, normalizedName } },
        upsert: true,
      },
    })),
  );
}
