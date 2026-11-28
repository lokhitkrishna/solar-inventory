import crypto from 'crypto';
import {
  BuildingStatus,
  EquipmentType,
  PhotoCategory,
  Prisma,
  VisitStatus,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { writeAudit } from './audit.service';
import { createPresignedUploadUrl, verifyObjectExists } from './storage.service';

export interface SyncVisitInput {
  clientVisitId: string;
  buildingId: string;
  planVersionId: string;
  visitDate: string;
  status: VisitStatus;
  progressStatus: BuildingStatus;
  remarks?: string | null;
  deviceId?: string | null;
  observations: Array<{
    planItemId?: string | null;
    equipmentType: EquipmentType;
    make?: string | null;
    specification?: string | null;
    capacity?: number | null;
    capacityUnit?: string | null;
    plannedQuantity: number;
    actualQuantity?: number | null;
    remarks?: string | null;
  }>;
}

export interface SyncVisitOutcome {
  clientVisitId: string;
  status: 'SYNCED' | 'FAILED';
  visitId?: string;
  visitNumber?: number;
  code?: string;
  message?: string;
}

export interface SyncPhotoInput {
  clientPhotoId: string;
  clientVisitId: string;
  mimeType: string;
  fileSize: number;
  category: PhotoCategory;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  capturedAt: string;
  width?: number | null;
  height?: number | null;
  storageKey?: string;
}

export interface SyncPhotoOutcome {
  clientPhotoId: string;
  status: 'SYNCED' | 'UPLOAD_REQUIRED' | 'FAILED';
  photoId?: string;
  visitId?: string;
  storageKey?: string;
  uploadUrl?: string;
  code?: string;
  message?: string;
}

export async function syncVisitsBatch(
  actorId: string,
  visits: SyncVisitInput[],
): Promise<SyncVisitOutcome[]> {
  const results: SyncVisitOutcome[] = [];

  for (const item of visits) {
    try {
      const existing = await prisma.visit.findUnique({
        where: { clientVisitId: item.clientVisitId },
        select: { id: true, visitorId: true, status: true, visitNumber: true },
      });

      if (existing) {
        if (existing.visitorId !== actorId) {
          results.push({
            clientVisitId: item.clientVisitId,
            status: 'FAILED',
            code: 'FORBIDDEN',
            message: 'You do not own this visit',
          });
          continue;
        }
        results.push({
          clientVisitId: item.clientVisitId,
          status: 'SYNCED',
          visitId: existing.id,
          visitNumber: existing.visitNumber,
        });
        continue;
      }

      const building = await prisma.building.findUnique({
        where: { id: item.buildingId },
        select: { id: true, archivedAt: true },
      });
      if (!building || building.archivedAt !== null) {
        results.push({
          clientVisitId: item.clientVisitId,
          status: 'FAILED',
          code: 'BUILDING_UNAVAILABLE',
          message: 'Building not found or archived',
        });
        continue;
      }

      const planVersion = await prisma.planVersion.findUnique({
        where: { id: item.planVersionId },
        select: { id: true, buildingId: true, isCurrent: true },
      });
      if (!planVersion || planVersion.buildingId !== item.buildingId) {
        results.push({
          clientVisitId: item.clientVisitId,
          status: 'FAILED',
          code: 'PLAN_NOT_FOUND',
          message: 'Referenced plan version does not exist for this building',
        });
        continue;
      }

      if (!planVersion.isCurrent) {
        results.push({
          clientVisitId: item.clientVisitId,
          status: 'FAILED',
          code: 'PLAN_VERSION_CONFLICT',
          message: 'Planned installation was updated on the server. Review before syncing.',
        });
        continue;
      }

      if (
        item.status === VisitStatus.SUBMITTED &&
        item.observations.some((o) => o.actualQuantity === null || o.actualQuantity === undefined)
      ) {
        results.push({
          clientVisitId: item.clientVisitId,
          status: 'FAILED',
          code: 'INCOMPLETE_OBSERVATIONS',
          message: 'All observations require actualQuantity before submitting',
        });
        continue;
      }

      const created = await prisma.$transaction(
        async (tx) => {
          const agg = await tx.visit.aggregate({
            where: { buildingId: item.buildingId },
            _max: { visitNumber: true },
          });
          const nextVisitNumber = (agg._max.visitNumber ?? 0) + 1;

          const visit = await tx.visit.create({
            data: {
              buildingId: item.buildingId,
              visitorId: actorId,
              planVersionId: item.planVersionId,
              visitNumber: nextVisitNumber,
              visitDate: new Date(item.visitDate),
              status: item.status,
              progressStatus: item.progressStatus,
              remarks: item.remarks ?? null,
              clientVisitId: item.clientVisitId,
              deviceId: item.deviceId ?? null,
              submittedAt: item.status === VisitStatus.SUBMITTED ? new Date() : null,
              observations: {
                create: item.observations.map((obs) => ({
                  planItemId: obs.planItemId ?? null,
                  equipmentType: obs.equipmentType,
                  make: obs.make ?? null,
                  specification: obs.specification ?? null,
                  capacity: obs.capacity ?? null,
                  capacityUnit: obs.capacityUnit ?? null,
                  plannedQuantity: obs.plannedQuantity,
                  actualQuantity: obs.actualQuantity ?? null,
                  remarks: obs.remarks ?? null,
                })),
              },
            },
            select: { id: true, visitNumber: true, buildingId: true, progressStatus: true },
          });

          if (item.status === VisitStatus.SUBMITTED) {
            await tx.building.update({
              where: { id: item.buildingId },
              data: { status: item.progressStatus },
            });
            await writeAudit(
              {
                userId: actorId,
                action: 'VISIT_SUBMITTED',
                entityType: 'VISIT',
                entityId: visit.id,
                changes: {
                  source: 'sync',
                  buildingId: visit.buildingId,
                  visitNumber: visit.visitNumber,
                },
              },
              tx,
            );
          }

          return visit;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      results.push({
        clientVisitId: item.clientVisitId,
        status: 'SYNCED',
        visitId: created.id,
        visitNumber: created.visitNumber,
      });
    } catch (err) {
      results.push({
        clientVisitId: item.clientVisitId,
        status: 'FAILED',
        code: 'SYNC_ERROR',
        message: err instanceof Error ? err.message : 'Failed to sync visit',
      });
    }
  }

  return results;
}

export async function syncPhotosBatch(
  actorId: string,
  photos: SyncPhotoInput[],
  baseUrl: string,
): Promise<SyncPhotoOutcome[]> {
  const results: SyncPhotoOutcome[] = [];

  for (const item of photos) {
    try {
      const existing = await prisma.photo.findUnique({
        where: { clientPhotoId: item.clientPhotoId },
        select: { id: true, visitId: true },
      });

      if (existing) {
        results.push({
          clientPhotoId: item.clientPhotoId,
          status: 'SYNCED',
          photoId: existing.id,
          visitId: existing.visitId,
        });
        continue;
      }

      const visit = await prisma.visit.findUnique({
        where: { clientVisitId: item.clientVisitId },
        select: { id: true, buildingId: true, visitorId: true, status: true },
      });

      if (!visit) {
        results.push({
          clientPhotoId: item.clientPhotoId,
          status: 'FAILED',
          code: 'VISIT_NOT_SYNCED',
          message: 'Parent visit has not been synced yet',
        });
        continue;
      }

      if (visit.visitorId !== actorId) {
        results.push({
          clientPhotoId: item.clientPhotoId,
          status: 'FAILED',
          code: 'FORBIDDEN',
          message: 'You do not own this visit',
        });
        continue;
      }

      if (visit.status !== VisitStatus.DRAFT) {
        results.push({
          clientPhotoId: item.clientPhotoId,
          status: 'FAILED',
          code: 'VISIT_IMMUTABLE',
          message: 'Cannot add photos to a submitted visit',
        });
        continue;
      }

      if (!item.storageKey) {
        const ext =
          item.mimeType === 'image/png'
            ? 'png'
            : item.mimeType === 'image/webp'
              ? 'webp'
              : 'jpg';
        const storageKey = `visits/${visit.id}/${crypto.randomUUID()}.${ext}`;
        const { uploadUrl } = await createPresignedUploadUrl({
          storageKey,
          mimeType: item.mimeType,
          fileSize: item.fileSize,
          baseUrl,
        });

        results.push({
          clientPhotoId: item.clientPhotoId,
          status: 'UPLOAD_REQUIRED',
          visitId: visit.id,
          storageKey,
          uploadUrl,
        });
        continue;
      }

      if (!item.storageKey.startsWith(`visits/${visit.id}/`)) {
        results.push({
          clientPhotoId: item.clientPhotoId,
          status: 'FAILED',
          code: 'INVALID_STORAGE_KEY',
          message: 'Storage key does not belong to this visit',
        });
        continue;
      }

      const stored = await verifyObjectExists(item.storageKey);
      const created = await prisma.photo.create({
        data: {
          visitId: visit.id,
          buildingId: visit.buildingId,
          storageKey: item.storageKey,
          category: item.category,
          latitude: item.latitude ?? null,
          longitude: item.longitude ?? null,
          accuracyMeters: item.accuracyMeters ?? null,
          capturedAt: new Date(item.capturedAt),
          uploadedById: actorId,
          fileSize: stored.size || item.fileSize,
          mimeType: item.mimeType,
          width: item.width ?? null,
          height: item.height ?? null,
          clientPhotoId: item.clientPhotoId,
        },
        select: { id: true, visitId: true },
      });

      results.push({
        clientPhotoId: item.clientPhotoId,
        status: 'SYNCED',
        photoId: created.id,
        visitId: created.visitId,
      });
    } catch (err) {
      results.push({
        clientPhotoId: item.clientPhotoId,
        status: 'FAILED',
        code: 'SYNC_ERROR',
        message: err instanceof Error ? err.message : 'Failed to sync photo',
      });
    }
  }

  return results;
}

export async function getSyncStatus(actorId: string) {
  const [syncedVisitCount, syncedPhotoCount, latestVisit] = await Promise.all([
    prisma.visit.count({ where: { visitorId: actorId } }),
    prisma.photo.count({ where: { uploadedById: actorId } }),
    prisma.visit.findFirst({
      where: { visitorId: actorId },
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    }),
  ]);

  return {
    userId: actorId,
    serverTime: new Date().toISOString(),
    syncedVisitCount,
    syncedPhotoCount,
    lastSyncedAt: latestVisit?.updatedAt.toISOString() ?? null,
  };
}
