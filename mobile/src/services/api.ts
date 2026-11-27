import axios from 'axios';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:4000/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface HealthData {
  status: 'ok' | 'degraded';
  time: string;
  db: 'up' | 'down';
}

interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
}

export async function fetchHealth(): Promise<HealthData> {
  const response = await api.get<ApiSuccessEnvelope<HealthData>>('/health');
  return response.data.data;
}
