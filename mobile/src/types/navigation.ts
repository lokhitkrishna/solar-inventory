export type AuthStackParamList = {
  Login: undefined;
};

export type SitesStackParamList = {
  SiteList: undefined;
  SiteDetail: { siteId: string; title?: string };
  BuildingOverview: { buildingId: string; title?: string };
};

export type ProfileStackParamList = {
  ProfileHome: undefined;
  Users: undefined;
};

export type RootTabParamList = {
  Home: undefined;
  Sites: undefined;
  Visits: undefined;
  Profile: undefined;
};
