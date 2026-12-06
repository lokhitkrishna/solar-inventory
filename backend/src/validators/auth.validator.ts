import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Valid email is required')
    .transform((val) => val.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
  deviceId: z.string().trim().max(128).optional(),
});

export const googleLoginSchema = z.object({
  idToken: z.string().min(1, 'Google ID token is required').max(4096),
  deviceId: z.string().trim().max(128).optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
  deviceId: z.string().trim().max(128).optional(),
});

export const logoutSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});
