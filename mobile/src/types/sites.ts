export type SiteStatus = 'ACTIVE' | 'COMPLETED' | 'INACTIVE';
export type BuildingStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'ON_HOLD';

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

export interface BuildingOverview {
  building: Omit<BuildingRecord, 'lastVisitDate'>;
  site: Omit<SiteRecord, 'buildingCount' | 'progressSummary'>;
  plan: null;
  latestVisit: null;
  visitCount: number;
}
