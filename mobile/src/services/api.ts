import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { AuthUser, PaginatedResponse, Role, UserRecord } from '../types/auth';
import {
  BuildingOverview,
  BuildingRecord,
  BuildingStatus,
  EquipmentType,
  PlanHistoryEntry,
  PlanVersionRecord,
  SiteRecord,
  SiteStatus,
} from '../types/sites';
import {
  EquipmentObservationRecord,
  PhotoCategory,
  PhotoRecord,
  UploadUrlResponse,
  VisitComparisonDetail,
  VisitListItem,
  VisitRecord,
  VisitStatus,
} from '../types/visits';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:4000/api/v1';

const REFRESH_TOKEN_KEY = 'solar_inventory_refresh_token';

let inMemoryAccessToken: string | null = null;
let onLogoutCallback: (() => void) | null = null;
let refreshInFlight: Promise<string> | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setOnLogoutCallback(cb: (() => void) | null): void {
  onLogoutCallback = cb;
}

export async function getStoredRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function setStoredRefreshToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

export async function clearStoredRefreshToken(): Promise<void> {
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
}

export interface AuthResponseData {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

async function performSingleFlightRefresh(): Promise<string> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const storedRefresh = await getStoredRefreshToken();
    if (!storedRefresh) {
      throw new Error('No refresh token available');
    }

    const response = await axios.post<ApiSuccessEnvelope<AuthResponseData>>(
      `${API_BASE_URL}/auth/refresh`,
      { refreshToken: storedRefresh },
      { headers: { 'Content-Type': 'application/json' }, timeout: 10000 },
    );

    const { accessToken, refreshToken } = response.data.data;
    setAccessToken(accessToken);
    await setStoredRefreshToken(refreshToken);
    return accessToken;
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableConfig | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url ?? '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/google') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        const newAccessToken = await performSingleFlightRefresh();
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        setAccessToken(null);
        await clearStoredRefreshToken();
        onLogoutCallback?.();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

export interface HealthData {
  status: 'ok' | 'degraded';
  time: string;
  db: 'up' | 'down';
}

export async function fetchHealth(): Promise<HealthData> {
  const response = await api.get<ApiSuccessEnvelope<HealthData>>('/health');
  return response.data.data;
}

export async function loginRequest(email: string, password: string): Promise<AuthResponseData> {
  const response = await api.post<ApiSuccessEnvelope<AuthResponseData>>('/auth/login', {
    email,
    password,
  });
  return response.data.data;
}

export async function googleLoginRequest(idToken: string): Promise<AuthResponseData> {
  const response = await api.post<ApiSuccessEnvelope<AuthResponseData>>('/auth/google', {
    idToken,
  });
  return response.data.data;
}

export async function refreshRequest(refreshToken: string): Promise<AuthResponseData> {
  const response = await axios.post<ApiSuccessEnvelope<AuthResponseData>>(
    `${API_BASE_URL}/auth/refresh`,
    { refreshToken },
    { headers: { 'Content-Type': 'application/json' }, timeout: 10000 },
  );
  return response.data.data;
}

export async function logoutRequest(refreshToken: string): Promise<void> {
  await api.post('/auth/logout', { refreshToken });
}

export async function listUsersRequest(params?: {
  page?: number;
  pageSize?: number;
  search?: string;
}): Promise<PaginatedResponse<UserRecord>> {
  const response = await api.get<ApiSuccessEnvelope<PaginatedResponse<UserRecord>>>('/users', {
    params,
  });
  return response.data.data;
}

export async function createUserRequest(payload: {
  name: string;
  email: string;
  password: string;
  role: Role;
}): Promise<UserRecord> {
  const response = await api.post<ApiSuccessEnvelope<UserRecord>>('/users', payload);
  return response.data.data;
}

export async function updateUserStatusRequest(
  id: string,
  isActive: boolean,
): Promise<UserRecord> {
  const response = await api.patch<ApiSuccessEnvelope<UserRecord>>(`/users/${id}/status`, {
    isActive,
  });
  return response.data.data;
}

export async function listSitesRequest(params?: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: SiteStatus;
  includeArchived?: boolean;
}): Promise<PaginatedResponse<SiteRecord>> {
  const response = await api.get<ApiSuccessEnvelope<PaginatedResponse<SiteRecord>>>('/sites', {
    params,
  });
  return response.data.data;
}

export async function getSiteRequest(id: string): Promise<SiteRecord> {
  const response = await api.get<ApiSuccessEnvelope<SiteRecord>>(`/sites/${id}`);
  return response.data.data;
}

export async function createSiteRequest(payload: {
  siteCode: string;
  institutionName: string;
  address?: string | null;
  city: string;
  state: string;
  status?: SiteStatus;
}): Promise<SiteRecord> {
  const response = await api.post<ApiSuccessEnvelope<SiteRecord>>('/sites', payload);
  return response.data.data;
}

export async function updateSiteRequest(
  id: string,
  payload: Partial<{
    siteCode: string;
    institutionName: string;
    address: string | null;
    city: string;
    state: string;
    status: SiteStatus;
  }>,
): Promise<SiteRecord> {
  const response = await api.patch<ApiSuccessEnvelope<SiteRecord>>(`/sites/${id}`, payload);
  return response.data.data;
}

export async function archiveSiteRequest(id: string): Promise<SiteRecord> {
  const response = await api.delete<ApiSuccessEnvelope<SiteRecord>>(`/sites/${id}`);
  return response.data.data;
}

export async function listBuildingsRequest(
  siteId: string,
  params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: BuildingStatus;
  },
): Promise<PaginatedResponse<BuildingRecord>> {
  const response = await api.get<ApiSuccessEnvelope<PaginatedResponse<BuildingRecord>>>(
    `/sites/${siteId}/buildings`,
    { params },
  );
  return response.data.data;
}

export async function createBuildingRequest(
  siteId: string,
  payload: {
    buildingCode: string;
    buildingName: string;
    description?: string | null;
    status?: BuildingStatus;
  },
): Promise<BuildingRecord> {
  const response = await api.post<ApiSuccessEnvelope<BuildingRecord>>(
    `/sites/${siteId}/buildings`,
    payload,
  );
  return response.data.data;
}

export async function updateBuildingRequest(
  id: string,
  payload: Partial<{
    buildingCode: string;
    buildingName: string;
    description: string | null;
    status: BuildingStatus;
  }>,
): Promise<BuildingRecord> {
  const response = await api.patch<ApiSuccessEnvelope<BuildingRecord>>(
    `/buildings/${id}`,
    payload,
  );
  return response.data.data;
}

export async function getBuildingOverviewRequest(id: string): Promise<BuildingOverview> {
  const response = await api.get<ApiSuccessEnvelope<BuildingOverview>>(
    `/buildings/${id}/overview`,
  );
  return response.data.data;
}

export interface PlanItemInputPayload {
  equipmentType: EquipmentType;
  make?: string | null;
  specification?: string | null;
  capacity?: number | null;
  capacityUnit?: string | null;
  quantity: number;
  sortOrder?: number;
}

export async function getCurrentPlanRequest(buildingId: string): Promise<PlanVersionRecord> {
  const response = await api.get<ApiSuccessEnvelope<PlanVersionRecord>>(
    `/buildings/${buildingId}/planned-installation`,
  );
  return response.data.data;
}

export async function createPlanRequest(
  buildingId: string,
  payload: { changeNote?: string; items: PlanItemInputPayload[] },
): Promise<PlanVersionRecord> {
  const response = await api.post<ApiSuccessEnvelope<PlanVersionRecord>>(
    `/buildings/${buildingId}/planned-installation`,
    payload,
  );
  return response.data.data;
}

export async function revisePlanRequest(
  buildingId: string,
  payload: { changeNote: string; items: PlanItemInputPayload[] },
): Promise<PlanVersionRecord> {
  const response = await api.patch<ApiSuccessEnvelope<PlanVersionRecord>>(
    `/buildings/${buildingId}/planned-installation`,
    payload,
  );
  return response.data.data;
}

export async function getPlanHistoryRequest(buildingId: string): Promise<PlanHistoryEntry[]> {
  const response = await api.get<ApiSuccessEnvelope<PlanHistoryEntry[]>>(
    `/buildings/${buildingId}/planned-installation/history`,
  );
  return response.data.data;
}

export async function getPlanVersionRequest(
  buildingId: string,
  version: number,
): Promise<PlanVersionRecord> {
  const response = await api.get<ApiSuccessEnvelope<PlanVersionRecord>>(
    `/buildings/${buildingId}/planned-installation/versions/${version}`,
  );
  return response.data.data;
}

export async function createVisitRequest(payload: {
  buildingId: string;
  progressStatus?: BuildingStatus;
  remarks?: string | null;
  clientVisitId?: string;
}): Promise<VisitRecord> {
  const response = await api.post<ApiSuccessEnvelope<VisitRecord>>('/visits', payload);
  return response.data.data;
}

export async function listVisitsRequest(params?: {
  page?: number;
  pageSize?: number;
  buildingId?: string;
  status?: VisitStatus;
}): Promise<PaginatedResponse<VisitListItem>> {
  const response = await api.get<ApiSuccessEnvelope<PaginatedResponse<VisitListItem>>>('/visits', {
    params,
  });
  return response.data.data;
}

export async function listBuildingVisitsRequest(
  buildingId: string,
  params?: { page?: number; pageSize?: number },
): Promise<PaginatedResponse<VisitListItem>> {
  const response = await api.get<ApiSuccessEnvelope<PaginatedResponse<VisitListItem>>>(
    `/buildings/${buildingId}/visits`,
    { params },
  );
  return response.data.data;
}

export async function getVisitRequest(id: string): Promise<VisitRecord> {
  const response = await api.get<ApiSuccessEnvelope<VisitRecord>>(`/visits/${id}`);
  return response.data.data;
}

export async function updateVisitRequest(
  id: string,
  payload: { progressStatus?: BuildingStatus; remarks?: string | null },
): Promise<VisitRecord> {
  const response = await api.patch<ApiSuccessEnvelope<VisitRecord>>(`/visits/${id}`, payload);
  return response.data.data;
}

export async function submitVisitRequest(
  id: string,
  payload?: { progressStatus?: BuildingStatus; remarks?: string | null },
): Promise<VisitRecord> {
  const response = await api.post<ApiSuccessEnvelope<VisitRecord>>(
    `/visits/${id}/submit`,
    payload ?? {},
  );
  return response.data.data;
}

export async function getVisitComparisonRequest(id: string): Promise<VisitComparisonDetail> {
  const response = await api.get<ApiSuccessEnvelope<VisitComparisonDetail>>(
    `/visits/${id}/comparison`,
  );
  return response.data.data;
}

export async function addExtraObservationRequest(
  visitId: string,
  payload: {
    equipmentType: EquipmentType;
    make?: string | null;
    specification?: string | null;
    capacity?: number | null;
    capacityUnit?: string | null;
    actualQuantity: number;
    remarks?: string | null;
  },
): Promise<EquipmentObservationRecord> {
  const response = await api.post<ApiSuccessEnvelope<EquipmentObservationRecord>>(
    `/visits/${visitId}/equipment`,
    payload,
  );
  return response.data.data;
}

export async function updateObservationRequest(
  observationId: string,
  payload: { actualQuantity?: number | null; remarks?: string | null },
): Promise<EquipmentObservationRecord> {
  const response = await api.patch<ApiSuccessEnvelope<EquipmentObservationRecord>>(
    `/equipment/${observationId}`,
    payload,
  );
  return response.data.data;
}

export async function deleteObservationRequest(observationId: string): Promise<void> {
  await api.delete(`/equipment/${observationId}`);
}

export async function requestPhotoUploadUrlRequest(
  visitId: string,
  payload: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; fileSize: number; category: PhotoCategory },
): Promise<UploadUrlResponse> {
  const response = await api.post<ApiSuccessEnvelope<UploadUrlResponse>>(
    `/visits/${visitId}/photos/upload-url`,
    payload,
  );
  return response.data.data;
}

export async function confirmPhotoRequest(
  visitId: string,
  payload: {
    storageKey: string;
    category: PhotoCategory;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    capturedAt: string;
    fileSize: number;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    width?: number | null;
    height?: number | null;
    clientPhotoId?: string;
  },
): Promise<PhotoRecord> {
  const response = await api.post<ApiSuccessEnvelope<PhotoRecord>>(
    `/visits/${visitId}/photos/confirm`,
    payload,
  );
  return response.data.data;
}

export async function listVisitPhotosRequest(visitId: string): Promise<PhotoRecord[]> {
  const response = await api.get<ApiSuccessEnvelope<PhotoRecord[]>>(`/visits/${visitId}/photos`);
  return response.data.data;
}

export async function deletePhotoRequest(photoId: string): Promise<void> {
  await api.delete(`/photos/${photoId}`);
}

export interface DashboardSummary {
  siteCount: number;
  buildingCount: number;
  buildingStatusCounts: Record<BuildingStatus, number>;
  visitCount: number;
  submittedVisitCount: number;
  draftVisitCount: number;
  photoCount: number;
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const response = await api.get<ApiSuccessEnvelope<DashboardSummary>>('/dashboard/summary');
  return response.data.data;
}

export async function fetchDashboardRecentVisits(limit = 5): Promise<
  Array<{
    id: string;
    visitNumber: number;
    visitDate: string;
    status: VisitStatus;
    overallCompletionPercentage: number;
    visitor: { id: string; name: string };
    building: {
      id: string;
      buildingCode: string;
      buildingName: string;
      site: { id: string; siteCode: string; institutionName: string };
    };
  }>
> {
  const response = await api.get<
    ApiSuccessEnvelope<
      Array<{
        id: string;
        visitNumber: number;
        visitDate: string;
        status: VisitStatus;
        overallCompletionPercentage: number;
        visitor: { id: string; name: string };
        building: {
          id: string;
          buildingCode: string;
          buildingName: string;
          site: { id: string; siteCode: string; institutionName: string };
        };
      }>
    >
  >('/dashboard/recent-visits', { params: { limit } });
  return response.data.data;
}

export interface SyncVisitOutcome {
  clientVisitId: string;
  status: 'SYNCED' | 'FAILED';
  visitId?: string;
  visitNumber?: number;
  code?: string;
  message?: string;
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

export async function syncVisitsRequest(
  visits: Array<{
    clientVisitId: string;
    buildingId: string;
    planVersionId: string;
    visitDate: string;
    status: VisitStatus;
    progressStatus: BuildingStatus;
    remarks?: string | null;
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
  }>,
): Promise<{ results: SyncVisitOutcome[] }> {
  const response = await api.post<ApiSuccessEnvelope<{ results: SyncVisitOutcome[] }>>(
    '/sync/visits',
    { visits },
  );
  return response.data.data;
}

export async function syncPhotosRequest(
  photos: Array<{
    clientPhotoId: string;
    clientVisitId: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    fileSize: number;
    category: PhotoCategory;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    capturedAt: string;
    width?: number | null;
    height?: number | null;
    storageKey?: string;
  }>,
): Promise<{ results: SyncPhotoOutcome[] }> {
  const response = await api.post<ApiSuccessEnvelope<{ results: SyncPhotoOutcome[] }>>(
    '/sync/photos',
    { photos },
  );
  return response.data.data;
}
