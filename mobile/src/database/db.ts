import * as SQLite from 'expo-sqlite';
import { BuildingRecord, OverviewPlanSummary, SiteRecord } from '../types/sites';
import {
  LocalObservationRow,
  LocalPhotoRow,
  LocalVisitRow,
  SyncState,
} from '../types/sync';
import { SCHEMA_STATEMENTS } from './schema';

const DB_NAME = 'solar_inventory.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initialized = false;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbInstance) {
    dbInstance = await SQLite.openDatabaseAsync(DB_NAME);
  }
  if (!initialized) {
    for (const sql of SCHEMA_STATEMENTS) {
      await dbInstance.execAsync(sql);
    }
    initialized = true;
  }
  return dbInstance;
}

export function resetDbCacheForTests(): void {
  dbInstance = null;
  initialized = false;
}

export async function cacheSites(sites: SiteRecord[]): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  for (const s of sites) {
    await db.runAsync(
      `INSERT OR REPLACE INTO local_sites
       (id, site_code, institution_name, city, state, status, payload_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [s.id, s.siteCode, s.institutionName, s.city, s.state, s.status, JSON.stringify(s), now],
    );
  }
}

export async function getCachedSites(): Promise<SiteRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ payload_json: string }>(
    'SELECT payload_json FROM local_sites ORDER BY institution_name ASC',
  );
  return rows.map((r) => JSON.parse(r.payload_json) as SiteRecord);
}

export async function cacheBuildings(
  buildings: BuildingRecord[],
  plansByBuilding?: Record<string, OverviewPlanSummary | null>,
): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  for (const b of buildings) {
    const planJson =
      plansByBuilding && plansByBuilding[b.id] !== undefined
        ? JSON.stringify(plansByBuilding[b.id])
        : null;
    await db.runAsync(
      `INSERT OR REPLACE INTO local_buildings
       (id, site_id, building_code, building_name, status, payload_json, plan_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, (SELECT plan_json FROM local_buildings WHERE id = ?)), ?)`,
      [
        b.id,
        b.siteId,
        b.buildingCode,
        b.buildingName,
        b.status,
        JSON.stringify(b),
        planJson,
        b.id,
        now,
      ],
    );
  }
}

export async function getCachedBuildings(siteId: string): Promise<BuildingRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ payload_json: string }>(
    'SELECT payload_json FROM local_buildings WHERE site_id = ? ORDER BY building_code ASC',
    [siteId],
  );
  return rows.map((r) => JSON.parse(r.payload_json) as BuildingRecord);
}

export async function saveLocalVisit(
  visit: LocalVisitRow,
  observations: LocalObservationRow[],
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO local_visits
     (client_visit_id, server_visit_id, building_id, visitor_id, plan_version_id,
      visit_date, status, progress_status, remarks, sync_state, sync_error, retry_count, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      visit.clientVisitId,
      visit.serverVisitId,
      visit.buildingId,
      visit.visitorId,
      visit.planVersionId,
      visit.visitDate,
      visit.status,
      visit.progressStatus,
      visit.remarks,
      visit.syncState,
      visit.syncError,
      visit.retryCount,
      visit.updatedAt,
    ],
  );

  for (const obs of observations) {
    await db.runAsync(
      `INSERT OR REPLACE INTO local_observations
       (client_obs_id, client_visit_id, server_obs_id, plan_item_id, equipment_type,
        make, specification, capacity, capacity_unit, planned_quantity, actual_quantity, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        obs.clientObsId,
        obs.clientVisitId,
        obs.serverObsId,
        obs.planItemId,
        obs.equipmentType,
        obs.make,
        obs.specification,
        obs.capacity,
        obs.capacityUnit,
        obs.plannedQuantity,
        obs.actualQuantity,
        obs.remarks,
      ],
    );
  }
}

export async function getLocalVisits(): Promise<LocalVisitRow[]> {
  const db = await getDatabase();
  return db.getAllAsync<LocalVisitRow>(
    `SELECT
      client_visit_id AS clientVisitId,
      server_visit_id AS serverVisitId,
      building_id AS buildingId,
      visitor_id AS visitorId,
      plan_version_id AS planVersionId,
      visit_date AS visitDate,
      status,
      progress_status AS progressStatus,
      remarks,
      sync_state AS syncState,
      sync_error AS syncError,
      retry_count AS retryCount,
      updated_at AS updatedAt
     FROM local_visits
     ORDER BY updated_at DESC`,
  );
}

export async function getLocalObservations(
  clientVisitId: string,
): Promise<LocalObservationRow[]> {
  const db = await getDatabase();
  return db.getAllAsync<LocalObservationRow>(
    `SELECT
      client_obs_id AS clientObsId,
      client_visit_id AS clientVisitId,
      server_obs_id AS serverObsId,
      plan_item_id AS planItemId,
      equipment_type AS equipmentType,
      make,
      specification,
      capacity,
      capacity_unit AS capacityUnit,
      planned_quantity AS plannedQuantity,
      actual_quantity AS actualQuantity,
      remarks
     FROM local_observations
     WHERE client_visit_id = ?`,
    [clientVisitId],
  );
}

export async function updateLocalObservation(
  clientObsId: string,
  actualQuantity: number | null,
  remarks: string | null,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE local_observations SET actual_quantity = ?, remarks = ? WHERE client_obs_id = ?`,
    [actualQuantity, remarks, clientObsId],
  );
}

export async function saveLocalPhoto(photo: LocalPhotoRow): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO local_photos
     (client_photo_id, client_visit_id, building_id, local_uri, category,
      latitude, longitude, accuracy_meters, captured_at, file_size, mime_type,
      width, height, sync_state, sync_error, retry_count, server_photo_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      photo.clientPhotoId,
      photo.clientVisitId,
      photo.buildingId,
      photo.localUri,
      photo.category,
      photo.latitude,
      photo.longitude,
      photo.accuracyMeters,
      photo.capturedAt,
      photo.fileSize,
      photo.mimeType,
      photo.width,
      photo.height,
      photo.syncState,
      photo.syncError,
      photo.retryCount,
      photo.serverPhotoId,
    ],
  );
}

export async function getLocalPhotosForVisit(
  clientVisitId: string,
): Promise<LocalPhotoRow[]> {
  const db = await getDatabase();
  return db.getAllAsync<LocalPhotoRow>(
    `SELECT
      client_photo_id AS clientPhotoId,
      client_visit_id AS clientVisitId,
      building_id AS buildingId,
      local_uri AS localUri,
      category,
      latitude,
      longitude,
      accuracy_meters AS accuracyMeters,
      captured_at AS capturedAt,
      file_size AS fileSize,
      mime_type AS mimeType,
      width,
      height,
      sync_state AS syncState,
      sync_error AS syncError,
      retry_count AS retryCount,
      server_photo_id AS serverPhotoId
     FROM local_photos
     WHERE client_visit_id = ?
     ORDER BY captured_at DESC`,
    [clientVisitId],
  );
}

export async function updateVisitSyncState(
  clientVisitId: string,
  syncState: SyncState,
  options?: { serverVisitId?: string; syncError?: string | null; incrementRetry?: boolean },
): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE local_visits
     SET sync_state = ?,
         server_visit_id = COALESCE(?, server_visit_id),
         sync_error = ?,
         retry_count = retry_count + ?,
         updated_at = ?
     WHERE client_visit_id = ?`,
    [
      syncState,
      options?.serverVisitId ?? null,
      options?.syncError ?? null,
      options?.incrementRetry ? 1 : 0,
      now,
      clientVisitId,
    ],
  );
}

export async function updatePhotoSyncState(
  clientPhotoId: string,
  syncState: SyncState,
  options?: { serverPhotoId?: string; syncError?: string | null; incrementRetry?: boolean },
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE local_photos
     SET sync_state = ?,
         server_photo_id = COALESCE(?, server_photo_id),
         sync_error = ?,
         retry_count = retry_count + ?
     WHERE client_photo_id = ?`,
    [
      syncState,
      options?.serverPhotoId ?? null,
      options?.syncError ?? null,
      options?.incrementRetry ? 1 : 0,
      clientPhotoId,
    ],
  );
}

export async function getPendingVisitsForSync(): Promise<LocalVisitRow[]> {
  const db = await getDatabase();
  return db.getAllAsync<LocalVisitRow>(
    `SELECT
      client_visit_id AS clientVisitId,
      server_visit_id AS serverVisitId,
      building_id AS buildingId,
      visitor_id AS visitorId,
      plan_version_id AS planVersionId,
      visit_date AS visitDate,
      status,
      progress_status AS progressStatus,
      remarks,
      sync_state AS syncState,
      sync_error AS syncError,
      retry_count AS retryCount,
      updated_at AS updatedAt
     FROM local_visits
     WHERE sync_state IN ('PENDING_SYNC', 'FAILED')
     ORDER BY updated_at ASC`,
  );
}

export async function getPendingPhotosForSync(): Promise<LocalPhotoRow[]> {
  const db = await getDatabase();
  return db.getAllAsync<LocalPhotoRow>(
    `SELECT
      client_photo_id AS clientPhotoId,
      client_visit_id AS clientVisitId,
      building_id AS buildingId,
      local_uri AS localUri,
      category,
      latitude,
      longitude,
      accuracy_meters AS accuracyMeters,
      captured_at AS capturedAt,
      file_size AS fileSize,
      mime_type AS mimeType,
      width,
      height,
      sync_state AS syncState,
      sync_error AS syncError,
      retry_count AS retryCount,
      server_photo_id AS serverPhotoId
     FROM local_photos
     WHERE sync_state IN ('PENDING_SYNC', 'FAILED')
     ORDER BY captured_at ASC`,
  );
}
