import { BuildingStatus, EquipmentType } from './sites';
import { PhotoCategory, VisitStatus } from './visits';

export type SyncState =
  | 'LOCAL_DRAFT'
  | 'PENDING_SYNC'
  | 'SYNCING'
  | 'SYNCED'
  | 'FAILED';

export interface LocalVisitRow {
  clientVisitId: string;
  serverVisitId: string | null;
  buildingId: string;
  visitorId: string;
  planVersionId: string;
  visitDate: string;
  status: VisitStatus;
  progressStatus: BuildingStatus;
  remarks: string | null;
  syncState: SyncState;
  syncError: string | null;
  retryCount: number;
  updatedAt: string;
}

export interface LocalObservationRow {
  clientObsId: string;
  clientVisitId: string;
  serverObsId: string | null;
  planItemId: string | null;
  equipmentType: EquipmentType;
  make: string | null;
  specification: string | null;
  capacity: number | null;
  capacityUnit: string | null;
  plannedQuantity: number;
  actualQuantity: number | null;
  remarks: string | null;
}

export interface LocalPhotoRow {
  clientPhotoId: string;
  clientVisitId: string;
  buildingId: string;
  localUri: string;
  category: PhotoCategory;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  capturedAt: string;
  fileSize: number;
  mimeType: string;
  width: number | null;
  height: number | null;
  syncState: SyncState;
  syncError: string | null;
  retryCount: number;
  serverPhotoId: string | null;
}
