export type AuthStackParamList = {
  Login: undefined;
};

export type SitesStackParamList = {
  SiteList: undefined;
  SiteDetail: { siteId: string; title?: string };
  BuildingOverview: { buildingId: string; title?: string };
  PlannedInstallation: {
    buildingId: string;
    siteId: string;
    readOnlyVersion?: number;
    title?: string;
  };
  PlanHistory: { buildingId: string; siteId: string; title?: string };
  ActualProgress: { visitId: string; title?: string };
  VisitSummary: { visitId: string; title?: string };
  VisitPhotos: { visitId: string; isEditable: boolean; title?: string };
};

export type VisitsStackParamList = {
  VisitsList: undefined;
  ActualProgress: { visitId: string; title?: string };
  VisitSummary: { visitId: string; title?: string };
  VisitPhotos: { visitId: string; isEditable: boolean; title?: string };
};

export type ProfileStackParamList = {
  ProfileHome: undefined;
  Users: undefined;
  Reports: undefined;
  SyncQueue: undefined;
};

export type RootTabParamList = {
  Home: undefined;
  Sites: undefined;
  Visits: undefined;
  Profile: undefined;
};
