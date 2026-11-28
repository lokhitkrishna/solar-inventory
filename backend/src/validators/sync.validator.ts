import { BuildingStatus, EquipmentType, PhotoCategory, VisitStatus } from '@prisma/client';
import { z } from 'zod';
import { ALLOWED_PHOTO_MIME_TYPES } from './photos.validator';

const syncObservationSchema = z.object({
  planItemId: z.string().uuid().nullable().optional(),
  equipmentType: z.nativeEnum(EquipmentType),
  make: z.string().trim().max(100).nullable().optional(),
  specification: z.string().trim().max(250).nullable().optional(),
  capacity: z.number().min(0).nullable().optional(),
  capacityUnit: z.string().trim().max(20).nullable().optional(),
  plannedQuantity: z.number().int().min(0),
  actualQuantity: z.number().int().min(0).nullable().optional(),
  remarks: z.string().trim().max(500).nullable().optional(),
});

export const syncVisitsSchema = z.object({
  visits: z
    .array(
      z.object({
        clientVisitId: z.string().trim().min(1).max(100),
        buildingId: z.string().uuid(),
        planVersionId: z.string().uuid(),
        visitDate: z.string().datetime(),
        status: z.nativeEnum(VisitStatus),
        progressStatus: z.nativeEnum(BuildingStatus),
        remarks: z.string().trim().max(1000).nullable().optional(),
        deviceId: z.string().trim().max(100).nullable().optional(),
        observations: z.array(syncObservationSchema).min(1),
      }),
    )
    .min(1)
    .max(50),
});

export const syncPhotosSchema = z.object({
  photos: z
    .array(
      z.object({
        clientPhotoId: z.string().trim().min(1).max(100),
        clientVisitId: z.string().trim().min(1).max(100),
        mimeType: z.enum(ALLOWED_PHOTO_MIME_TYPES),
        fileSize: z.number().int().min(1).max(10 * 1024 * 1024),
        category: z.nativeEnum(PhotoCategory),
        latitude: z.number().min(-90).max(90).nullable().optional(),
        longitude: z.number().min(-180).max(180).nullable().optional(),
        accuracyMeters: z.number().min(0).nullable().optional(),
        capturedAt: z.string().datetime(),
        width: z.number().int().min(1).nullable().optional(),
        height: z.number().int().min(1).nullable().optional(),
        storageKey: z.string().trim().max(300).optional(),
      }),
    )
    .min(1)
    .max(100),
});
