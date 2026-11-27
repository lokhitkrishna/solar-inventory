import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { AuthUser, PaginatedResponse, Role, UserRecord } from '../types/auth';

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
