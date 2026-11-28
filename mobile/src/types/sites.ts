export type SiteStatus = 'ACTIVE' | 'COMPLETED' | 'INACTIVE';
export type BuildingStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'ON_HOLD';
export type EquipmentType = 'MODULE' | 'INVERTER' | 'ACDB' | 'OTHER';

export interface ProgressSummary {
  NOT_STARTED: number;
  IN_PROGRESS: number;
  COMPLETED: number;
  ON_HOLD: number;
}

export interface SiteRecord {
  id: string;
  siteCode: string;
  institutionName: string;
  address: string | null;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  status: SiteStatus;
  archivedAt: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  buildingCount: number;
  progressSummary: ProgressSummary;
}

export interface BuildingRecord {
  id: string;
  siteId: string;
  buildingCode: string;
  buildingName: string;
  description: string | null;
  status: BuildingStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastVisitDate: string | null;
}

export interface PlanItemRecord {
  id: string;
  planVersionId: string;
  equipmentType: EquipmentType;
  make: string | null;
  specification: string | null;
  capacity: number | null;
  capacityUnit: string | null;
  quantity: number;
  sortOrder: number;
}

export interface PlanDiffSummary {
  added: number;
  removed: number;
  changed: number;
  previousVersion: number;
  newVersion: number;
}

export interface PlanVersionRecord {
  id: string;
  buildingId: string;
  version: number;
  isCurrent: boolean;
  changeNote: string | null;
  createdBy: { id: string; name: string };
  createdAt: string;
  items: PlanItemRecord[];
  grouped: Record<EquipmentType, PlanItemRecord[]>;
  diffSummary?: PlanDiffSummary;
}

export interface PlanHistoryEntry {
  id: string;
  buildingId: string;
  version: number;
  isCurrent: boolean;
  changeNote: string | null;
  createdBy: { id: string; name: string };
  createdAt: string;
  itemRowCount: number;
  quantityByType: Record<EquipmentType, number>;
}

export interface OverviewPlanSummary {
  version: number;
  createdAt: string;
  totalsByType: Record<EquipmentType, { rowCount: number; totalQuantity: number }>;
  items: PlanItemRecord[];
}

export interface LatestVisitOverview {
  id: string;
  visitNumber: number;
  visitDate: string;
  status: 'DRAFT' | 'SUBMITTED';
  progressStatus: BuildingStatus;
  visitor: { id: string; name: string };
  overallCompletionPercentage: number;
}

export interface BuildingOverview {
  building: Omit<BuildingRecord, 'lastVisitDate'>;
  site: Omit<SiteRecord, 'buildingCount' | 'progressSummary'>;
  plan: OverviewPlanSummary | null;
  latestVisit: LatestVisitOverview | null;
  visitCount: number;
}
