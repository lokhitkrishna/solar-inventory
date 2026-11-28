import NetInfo from '@react-native-community/netinfo';
import {
  getLocalObservations,
  getPendingPhotosForSync,
  getPendingVisitsForSync,
  updatePhotoSyncState,
  updateVisitSyncState,
} from '../database/db';
import { syncPhotosRequest, syncVisitsRequest } from './api';

export interface SyncRunSummary {
  offline: boolean;
  visitsSynced: number;
  visitsFailed: number;
  photosSynced: number;
  photosFailed: number;
}

export function getExponentialBackoffMs(retryCount: number): number {
  return Math.min(60_000, 1000 * 2 ** Math.max(0, retryCount));
}

export async function runSyncQueue(): Promise<SyncRunSummary> {
  const netState = await NetInfo.fetch();
  if (!netState.isConnected || netState.isInternetReachable === false) {
    return {
      offline: true,
      visitsSynced: 0,
      visitsFailed: 0,
      photosSynced: 0,
      photosFailed: 0,
    };
  }

  let visitsSynced = 0;
  let visitsFailed = 0;
  let photosSynced = 0;
  let photosFailed = 0;

  const pendingVisits = await getPendingVisitsForSync();
  if (pendingVisits.length > 0) {
    const payload = [];
    for (const v of pendingVisits) {
      await updateVisitSyncState(v.clientVisitId, 'SYNCING');
      const observations = await getLocalObservations(v.clientVisitId);
      payload.push({
        clientVisitId: v.clientVisitId,
        buildingId: v.buildingId,
        planVersionId: v.planVersionId,
        visitDate: v.visitDate,
        status: v.status,
        progressStatus: v.progressStatus,
        remarks: v.remarks,
        observations: observations.map((o) => ({
          planItemId: o.planItemId,
          equipmentType: o.equipmentType,
          make: o.make,
          specification: o.specification,
          capacity: o.capacity,
          capacityUnit: o.capacityUnit,
          plannedQuantity: o.plannedQuantity,
          actualQuantity: o.actualQuantity,
          remarks: o.remarks,
        })),
      });
    }

    try {
      const { results } = await syncVisitsRequest(payload);
      for (const outcome of results) {
        if (outcome.status === 'SYNCED') {
          await updateVisitSyncState(outcome.clientVisitId, 'SYNCED', {
            serverVisitId: outcome.visitId,
            syncError: null,
          });
          visitsSynced += 1;
        } else {
          await updateVisitSyncState(outcome.clientVisitId, 'FAILED', {
            syncError: outcome.message ?? outcome.code ?? 'Sync failed',
            incrementRetry: true,
          });
          visitsFailed += 1;
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network sync failed';
      for (const v of pendingVisits) {
        await updateVisitSyncState(v.clientVisitId, 'FAILED', {
          syncError: message,
          incrementRetry: true,
        });
        visitsFailed += 1;
      }
    }
  }

  const pendingPhotos = await getPendingPhotosForSync();
  for (const photo of pendingPhotos) {
    await updatePhotoSyncState(photo.clientPhotoId, 'SYNCING');
    try {
      const mimeType = photo.mimeType as 'image/jpeg' | 'image/png' | 'image/webp';
      const step1 = await syncPhotosRequest([
        {
          clientPhotoId: photo.clientPhotoId,
          clientVisitId: photo.clientVisitId,
          mimeType,
          fileSize: photo.fileSize,
          category: photo.category,
          latitude: photo.latitude,
          longitude: photo.longitude,
          accuracyMeters: photo.accuracyMeters,
          capturedAt: photo.capturedAt,
          width: photo.width,
          height: photo.height,
        },
      ]);

      const outcome1 = step1.results[0];
      if (!outcome1) {
        throw new Error('Empty sync response');
      }

      if (outcome1.status === 'SYNCED') {
        await updatePhotoSyncState(photo.clientPhotoId, 'SYNCED', {
          serverPhotoId: outcome1.photoId,
          syncError: null,
        });
        photosSynced += 1;
        continue;
      }

      if (outcome1.status === 'FAILED' || !outcome1.uploadUrl || !outcome1.storageKey) {
        await updatePhotoSyncState(photo.clientPhotoId, 'FAILED', {
          syncError: outcome1.message ?? outcome1.code ?? 'Photo sync failed',
          incrementRetry: true,
        });
        photosFailed += 1;
        continue;
      }

      const fileRes = await fetch(photo.localUri);
      const blob = await fileRes.blob();
      const putRes = await fetch(outcome1.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: blob,
      });
      if (!putRes.ok) {
        throw new Error(`Upload failed (${putRes.status})`);
      }

      const step2 = await syncPhotosRequest([
        {
          clientPhotoId: photo.clientPhotoId,
          clientVisitId: photo.clientVisitId,
          mimeType,
          fileSize: photo.fileSize,
          category: photo.category,
          latitude: photo.latitude,
          longitude: photo.longitude,
          accuracyMeters: photo.accuracyMeters,
          capturedAt: photo.capturedAt,
          width: photo.width,
          height: photo.height,
          storageKey: outcome1.storageKey,
        },
      ]);

      const outcome2 = step2.results[0];
      if (outcome2?.status === 'SYNCED') {
        await updatePhotoSyncState(photo.clientPhotoId, 'SYNCED', {
          serverPhotoId: outcome2.photoId,
          syncError: null,
        });
        photosSynced += 1;
      } else {
        await updatePhotoSyncState(photo.clientPhotoId, 'FAILED', {
          syncError: outcome2?.message ?? 'Photo confirmation failed',
          incrementRetry: true,
        });
        photosFailed += 1;
      }
    } catch (err) {
      await updatePhotoSyncState(photo.clientPhotoId, 'FAILED', {
        syncError: err instanceof Error ? err.message : 'Photo upload failed',
        incrementRetry: true,
      });
      photosFailed += 1;
    }
  }

  return {
    offline: false,
    visitsSynced,
    visitsFailed,
    photosSynced,
    photosFailed,
  };
}
