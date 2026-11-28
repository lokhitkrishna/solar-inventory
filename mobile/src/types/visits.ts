import { BuildingStatus, EquipmentType } from './sites';

export type VisitStatus = 'DRAFT' | 'SUBMITTED';

export type PhotoCategory =
  | 'SOLAR_MODULES'
  | 'INVERTER'
  | 'ACDB'
  | 'INSTALLATION_AREA'
  | 'OTHER';

export interface PhotoRecord {
  id: string;
  visitId: string;
  buildingId: string;
  storageKey: string;
  category: PhotoCategory;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  capturedAt: string;
  fileSize: number;
  mimeType: string;
  width: number | null;
  height: number | null;
  downloadUrl: string;
  createdAt: string;
}

export interface UploadUrlResponse {
  storageKey: string;
  uploadUrl: string;
  method: 'PUT';
  expiresInSeconds: number;
}

export interface EquipmentObservationRecord {
  id: string;
  visitId: string;
  planItemId: string | null;
  equipmentType: EquipmentType;
  make: string | null;
  specification: string | null;
  capacity: number | null;
  capacityUnit: string | null;
  plannedQuantity: number;
  actualQuantity: number | null;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ObservationComparison {
  observationId: string;
  planItemId: string | null;
  isExtra: boolean;
  equipmentType: EquipmentType;
  make: string | null;
  specification: string | null;
  capacity: number | null;
  capacityUnit: string | null;
  plannedQuantity: number;
  actualQuantity: number | null;
  remainingQuantity: number;
  completionPercentage: number;
  remarks: string | null;
}

export interface VisitComparisonSummary {
  totalPlanned: number;
  totalActual: number;
  totalRemaining: number;
  overallCompletionPercentage: number;
  items: ObservationComparison[];
}

export interface VisitRecord {
  id: string;
  buildingId: string;
  visitorId: string;
  planVersionId: string;
  visitNumber: number;
  visitDate: string;
  status: VisitStatus;
  progressStatus: BuildingStatus;
  remarks: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  visitor?: { id: string; name: string; email: string };
  building?: {
    id: string;
    buildingCode: string;
    buildingName: string;
    site: { id: string; siteCode: string; institutionName: string };
  };
  observations: EquipmentObservationRecord[];
  comparison: VisitComparisonSummary;
}

export interface VisitListItem {
  id: string;
  buildingId: string;
  visitorId: string;
  visitNumber: number;
  visitDate: string;
  status: VisitStatus;
  progressStatus: BuildingStatus;
  remarks: string | null;
  visitor: { id: string; name: string; email: string };
  building: {
    id: string;
    buildingCode: string;
    buildingName: string;
    site: { id: string; siteCode: string; institutionName: string };
  };
  comparisonSummary: Omit<VisitComparisonSummary, 'items'>;
}

export interface VisitComparisonDetail extends VisitComparisonSummary {
  visitId: string;
  visitNumber: number;
  visitDate: string;
  status: VisitStatus;
  progressStatus: BuildingStatus;
  visitor: { id: string; name: string };
  building: {
    id: string;
    buildingCode: string;
    buildingName: string;
    site: { id: string; siteCode: string; institutionName: string };
  };
  planVersion: { id: string; version: number };
}
