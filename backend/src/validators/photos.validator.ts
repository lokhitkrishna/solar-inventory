import { PhotoCategory } from '@prisma/client';
import { z } from 'zod';

export const ALLOWED_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const visitPhotoParamSchema = z.object({
  id: z.string().uuid('Invalid visit ID'),
});

export const buildingPhotoParamSchema = z.object({
  id: z.string().uuid('Invalid building ID'),
});

export const photoIdParamSchema = z.object({
  id: z.string().uuid('Invalid photo ID'),
});

export const requestUploadUrlSchema = z.object({
  mimeType: z.enum(ALLOWED_PHOTO_MIME_TYPES, {
    errorMap: () => ({ message: 'Only JPEG, PNG, and WebP images are allowed' }),
  }),
  fileSize: z
    .number()
    .int()
    .min(1, 'File size must be positive')
    .max(10 * 1024 * 1024, 'Photo exceeds maximum allowed size of 10 MB'),
  category: z.nativeEnum(PhotoCategory),
});

export const confirmPhotoSchema = z.object({
  storageKey: z.string().min(1, 'storageKey is required').max(300),
  category: z.nativeEnum(PhotoCategory),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  accuracyMeters: z.number().min(0).nullable().optional(),
  capturedAt: z.string().datetime('capturedAt must be an ISO-8601 datetime'),
  fileSize: z.number().int().min(1).max(10 * 1024 * 1024),
  mimeType: z.enum(ALLOWED_PHOTO_MIME_TYPES),
  width: z.number().int().min(1).nullable().optional(),
  height: z.number().int().min(1).nullable().optional(),
  clientPhotoId: z.string().trim().max(100).optional(),
});
