import type { FilterQuery } from 'mongoose';
import { LEAD_SELECT_ALL_LIMIT } from '@lead-finder/shared';
import type {
  AuthUser,
  BulkLeadActionRequest,
  CreateSavedListRequest,
  Lead,
  LeadFacets,
  LeadIdsResponse,
  LeadQuery,
  LeadsPaginatedResponse,
  RecordConsentRequest,
  SavedLeadList,
  UpdateLeadNotesRequest,
  UpdateLeadStatusRequest,
} from '@lead-finder/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { AuditLogModel } from '../../models/AuditLog.model.js';
import { ConsentModel } from '../../models/Consent.model.js';
import { LeadModel, type LeadDocumentAttrs } from '../../models/Lead.model.js';
import { LeadListModel } from '../../models/LeadList.model.js';
import { MessageModel } from '../../models/Message.model.js';
import { rememberRejected } from '../business/rejectedBusinesses.js';
import {
  assertValidLeadStatusTransition,
  isValidLeadStatusTransition,
  resolveEligibilityForConsent,
} from './leadRules.js';

function mapLeadDocToDto(doc: LeadDocumentAttrs & { _id: unknown }): Lead {
  return {
    id: String(doc._id),
    userId: doc.userId,
    workspaceId: doc.workspaceId,
    placeId: doc.placeId,
    name: doc.name,
    category: doc.category,
    address: doc.address,
    city: doc.city,
    phone: doc.phone,
    officialWebsite: doc.officialWebsite,
    mapLink: doc.mapLink,
    rating: doc.rating,
    websiteStatus: doc.websiteStatus,
    websiteEvidence: doc.websiteEvidence,
    eligibility: doc.eligibility,
    consentBasis: doc.consentBasis,
    consentHistory: doc.consentHistory,
    leadStatus: doc.leadStatus,
    statusHistory: doc.statusHistory,
    messageHistory: doc.messageHistory,
    listIds: doc.listIds,
    notes: doc.notes,
    lastContactedAt: doc.lastContactedAt,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

type LeadFilterInput = Omit<LeadQuery, 'page' | 'pageSize'>;

export class LeadService {
  private buildLeadFilter(auth: AuthUser, query: LeadFilterInput): FilterQuery<LeadDocumentAttrs> {
    const filter: FilterQuery<LeadDocumentAttrs> = {
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    };

    if (query.category && query.category !== 'ALL') {
      filter.category = query.category;
    }
    if (query.city && query.city !== 'ALL') {
      // Leads saved before the searched location was kept fall back to their address city.
      filter.$and = [{ $or: [{ searchedIn: query.city }, { searchedIn: null, city: query.city }] }];
    }
    if (query.websiteStatus && query.websiteStatus !== 'ALL') {
      filter.websiteStatus = query.websiteStatus;
    }
    if (query.leadStatus && query.leadStatus !== 'ALL') {
      filter.leadStatus = query.leadStatus;
    }
    if (query.eligibility && query.eligibility !== 'ALL') {
      filter.eligibility = query.eligibility;
    }
    if (query.listId && query.listId !== 'ALL') {
      filter.listIds = query.listId;
    }
    if (query.createdFrom || query.createdTo) {
      filter.createdAt = {
        ...(query.createdFrom ? { $gte: new Date(query.createdFrom) } : {}),
        ...(query.createdTo ? { $lt: new Date(query.createdTo) } : {}),
      };
    }
    if (query.search && query.search.trim().length > 0) {
      const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { city: regex }, { category: regex }, { phone: regex }];
    }
    return filter;
  }

  public async listLeads(auth: AuthUser, query: LeadQuery): Promise<LeadsPaginatedResponse> {
    const filter = this.buildLeadFilter(auth, query);
    const skip = (query.page - 1) * query.pageSize;
    const [docs, total] = await Promise.all([
      LeadModel.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(query.pageSize).lean(),
      LeadModel.countDocuments(filter),
    ]);

    return {
      items: docs.map(mapLeadDocToDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** IDs of every lead matching the filter (capped), for "select all matching". */
  public async listLeadIds(auth: AuthUser, query: LeadFilterInput): Promise<LeadIdsResponse> {
    const filter = this.buildLeadFilter(auth, query);
    const [docs, total] = await Promise.all([
      LeadModel.find(filter, { _id: 1 })
        .sort({ updatedAt: -1 })
        .limit(LEAD_SELECT_ALL_LIMIT)
        .lean(),
      LeadModel.countDocuments(filter),
    ]);
    return {
      ids: docs.map((d) => String(d._id)),
      total,
      truncated: total > docs.length,
    };
  }

  /** Searched locations and categories that have leads, across the workspace, so filters are not limited to one page. */
  public async getFacets(auth: AuthUser): Promise<LeadFacets> {
    const scope = { userId: auth.userId, workspaceId: auth.workspaceId };
    const [cities, categories] = await Promise.all([
      LeadModel.aggregate<{ _id: string }>([
        { $match: scope },
        { $group: { _id: { $ifNull: ['$searchedIn', '$city'] } } },
      ]),
      LeadModel.distinct('category', scope),
    ]);
    const clean = (values: unknown[]) =>
      values
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .sort((a, b) => a.localeCompare(b));
    return { cities: clean(cities.map((c) => c._id)), categories: clean(categories) };
  }

  public async getLeadById(auth: AuthUser, leadId: string): Promise<Lead> {
    const doc = await LeadModel.findOne({
      _id: leadId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    }).lean();
    if (!doc) {
      throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    }
    return mapLeadDocToDto(doc);
  }

  public async updateStatus(
    auth: AuthUser,
    leadId: string,
    payload: UpdateLeadStatusRequest,
  ): Promise<Lead> {
    const doc = await LeadModel.findOne({
      _id: leadId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });
    if (!doc) {
      throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    }

    assertValidLeadStatusTransition(doc.leadStatus, payload.leadStatus);

    const prevStatus = doc.leadStatus;
    if (prevStatus !== payload.leadStatus) {
      doc.statusHistory.push({
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromStatus: prevStatus,
        toStatus: payload.leadStatus,
        changedAt: new Date().toISOString(),
        changedBy: auth.name,
        note: payload.note,
      });
      doc.leadStatus = payload.leadStatus;
      if (payload.leadStatus === 'Opted Out') {
        doc.eligibility = 'OPTED_OUT';
        doc.consentHistory.push({
          id: `con-${Date.now()}`,
          basis: doc.consentBasis,
          recordedAt: new Date().toISOString(),
          recordedBy: auth.name,
          note: payload.note ?? 'Marked Opted Out manually.',
          action: 'opt_out',
        });
        await ConsentModel.create({
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          leadId: String(doc._id),
          normalizedPhone: doc.normalizedPhone,
          action: 'opt_out',
          basis: doc.consentBasis,
          note: payload.note ?? 'Manual opt-out',
          recordedBy: auth.name,
        });
      }
      await doc.save();

      await AuditLogModel.create({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        action: payload.leadStatus === 'Opted Out' ? 'lead.opted_out' : 'lead.status_changed',
        targetType: 'lead',
        targetId: String(doc._id),
        summary: `Changed status ${prevStatus} -> ${payload.leadStatus}`,
        metadata: { fromStatus: prevStatus, toStatus: payload.leadStatus },
      });
    }

    return mapLeadDocToDto(doc.toObject());
  }

  public async recordConsent(
    auth: AuthUser,
    leadId: string,
    payload: RecordConsentRequest,
  ): Promise<Lead> {
    const doc = await LeadModel.findOne({
      _id: leadId,
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });
    if (!doc) {
      throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    }

    const nextEligibility = resolveEligibilityForConsent({
      currentEligibility: doc.eligibility,
      phone: doc.phone,
      basis: payload.basis,
      action: 'opt_in',
    });

    doc.eligibility = nextEligibility;
    doc.consentBasis = payload.basis;
    doc.consentHistory.push({
      id: `con-${Date.now()}`,
      basis: payload.basis,
      recordedAt: new Date().toISOString(),
      recordedBy: auth.name,
      note: payload.note,
      action: 'opt_in',
    });
    await doc.save();

    await ConsentModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      leadId: String(doc._id),
      normalizedPhone: doc.normalizedPhone,
      action: 'opt_in',
      basis: payload.basis,
      note: payload.note,
      recordedBy: auth.name,
    });

    await AuditLogModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      action: 'lead.consent_recorded',
      targetType: 'lead',
      targetId: String(doc._id),
      summary: `Recorded consent basis: ${payload.basis}`,
      metadata: { basis: payload.basis, eligibility: nextEligibility },
    });

    return mapLeadDocToDto(doc.toObject());
  }

  public async updateNotes(
    auth: AuthUser,
    leadId: string,
    payload: UpdateLeadNotesRequest,
  ): Promise<Lead> {
    const doc = await LeadModel.findOneAndUpdate(
      { _id: leadId, userId: auth.userId, workspaceId: auth.workspaceId },
      { $set: { notes: payload.notes } },
      { new: true },
    ).lean();
    if (!doc) {
      throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    }
    return mapLeadDocToDto(doc);
  }

  public async deleteLead(auth: AuthUser, leadId: string): Promise<{ deleted: boolean }> {
    const { deletedCount } = await this.bulkDelete(auth, [leadId]);
    if (deletedCount === 0) {
      throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    }
    return { deleted: true };
  }

  public async bulkAddToList(
    auth: AuthUser,
    payload: BulkLeadActionRequest,
  ): Promise<{ modifiedCount: number }> {
    if (!payload.listId) {
      throw new AppError(400, 'MISSING_LIST_ID', 'Target listId is required.');
    }
    const res = await LeadModel.updateMany(
      { _id: { $in: payload.leadIds }, userId: auth.userId, workspaceId: auth.workspaceId },
      { $addToSet: { listIds: payload.listId } },
    );
    return { modifiedCount: res.modifiedCount };
  }

  public async bulkUpdateStatus(
    auth: AuthUser,
    payload: BulkLeadActionRequest,
  ): Promise<{ updatedCount: number; skippedCount: number }> {
    if (!payload.leadStatus) {
      throw new AppError(400, 'MISSING_LEAD_STATUS', 'Target leadStatus is required.');
    }
    const targetStatus = payload.leadStatus;
    const docs = await LeadModel.find({
      _id: { $in: payload.leadIds },
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    });

    const eligibleDocs = docs.filter(
      (doc) =>
        doc.leadStatus !== targetStatus && isValidLeadStatusTransition(doc.leadStatus, targetStatus),
    );
    const updatedCount = eligibleDocs.length;
    // Leads that were requested but not found count as skipped too.
    const skippedCount = payload.leadIds.length - updatedCount;
    const nowIso = new Date().toISOString();
    const isOptOut = targetStatus === 'Opted Out';

    // Saves are independent per document, so run them concurrently instead of one round-trip at a time.
    await Promise.all(
      eligibleDocs.map((doc, idx) => {
        const prevStatus = doc.leadStatus;
        doc.statusHistory.push({
          id: `st-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          fromStatus: prevStatus,
          toStatus: targetStatus,
          changedAt: nowIso,
          changedBy: auth.name,
          note: 'Bulk status update',
        });
        doc.leadStatus = targetStatus;
        if (isOptOut) {
          doc.eligibility = 'OPTED_OUT';
          doc.consentHistory.push({
            id: `con-${Date.now()}-${idx}`,
            basis: doc.consentBasis,
            recordedAt: nowIso,
            recordedBy: auth.name,
            note: 'Bulk Opted Out',
            action: 'opt_out',
          });
        }
        return doc.save();
      }),
    );

    // Opt-outs must land in the consent ledger exactly like single opt-outs do.
    if (isOptOut && eligibleDocs.length > 0) {
      await ConsentModel.insertMany(
        eligibleDocs.map((doc) => ({
          userId: auth.userId,
          workspaceId: auth.workspaceId,
          leadId: String(doc._id),
          normalizedPhone: doc.normalizedPhone,
          action: 'opt_out' as const,
          basis: doc.consentBasis,
          note: 'Bulk opt-out',
          recordedBy: auth.name,
        })),
      );
    }

    if (updatedCount > 0) {
      await AuditLogModel.create({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        action: 'lead.status_changed',
        targetType: 'lead',
        targetId: auth.workspaceId,
        summary: `Bulk updated ${updatedCount} lead(s) to ${targetStatus}`,
        metadata: { targetStatus, updatedCount, skippedCount },
      });
    }

    return { updatedCount, skippedCount };
  }

  public async bulkDelete(
    auth: AuthUser,
    leadIds: readonly string[],
  ): Promise<{ deletedCount: number }> {
    const scope = { userId: auth.userId, workspaceId: auth.workspaceId };
    const leads = await LeadModel.find(
      { ...scope, _id: { $in: leadIds } },
      { placeId: 1, normalizedPhone: 1, normalizedName: 1 },
    ).lean();
    const ids = leads.map((l) => String(l._id));
    // Remembered first, so a failure halfway cannot let autopilot find them again.
    await rememberRejected(auth, leads);
    const res = await LeadModel.deleteMany({ ...scope, _id: { $in: ids } });
    await MessageModel.deleteMany({ ...scope, leadId: { $in: ids } });
    if (res.deletedCount > 0) {
      await AuditLogModel.create({
        userId: auth.userId,
        workspaceId: auth.workspaceId,
        action: 'lead.deleted',
        targetType: 'lead',
        targetId: auth.workspaceId,
        summary: `Bulk deleted ${res.deletedCount} lead(s)`,
        metadata: { deletedCount: res.deletedCount },
      });
    }
    return { deletedCount: res.deletedCount };
  }

  public async getSavedLists(auth: AuthUser): Promise<SavedLeadList[]> {
    const lists = await LeadListModel.find({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
    })
      .sort({ createdAt: -1 })
      .lean();

    const counts = await LeadModel.aggregate<{ _id: string; count: number }>([
      { $match: { userId: auth.userId, workspaceId: auth.workspaceId } },
      { $unwind: '$listIds' },
      { $group: { _id: '$listIds', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [c._id, c.count]));

    return lists.map((list) => ({
      id: String(list._id),
      name: list.name,
      description: list.description,
      leadCount: countMap.get(String(list._id)) ?? 0,
      createdAt: list.createdAt.toISOString(),
    }));
  }

  public async createSavedList(
    auth: AuthUser,
    payload: CreateSavedListRequest,
  ): Promise<SavedLeadList> {
    const created = await LeadListModel.create({
      userId: auth.userId,
      workspaceId: auth.workspaceId,
      name: payload.name,
      description: payload.description,
    });
    return {
      id: String(created._id),
      name: created.name,
      description: created.description,
      leadCount: 0,
      createdAt: created.createdAt.toISOString(),
    };
  }
}
