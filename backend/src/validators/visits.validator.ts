import { BuildingStatus, EquipmentType, VisitStatus } from '@prisma/client';
import { z } from 'zod';
import { paginationQuerySchema } from './common.validator';

export const visitIdParamSchema = z.object({
  id: z.string().uuid('Invalid visit ID'),
});

export const buildingVisitsParamSchema = z.object({
  id: z.string().uuid('Invalid building ID'),
});

export const observationIdParamSchema = z.object({
  id: z.string().uuid('Invalid observation ID'),
});

export const createVisitSchema = z.object({
  buildingId: z.string().uuid('Invalid building ID'),
  visitDate: z.string().datetime().optional(),
  progressStatus: z.nativeEnum(BuildingStatus).optional(),
  remarks: z.string().trim().max(1000).nullable().optional(),
  clientVisitId: z.string().trim().max(100).optional(),
  deviceId: z.string().trim().max(100).optional(),
});

export const updateVisitSchema = z
  .object({
    visitDate: z.string().datetime().optional(),
    progressStatus: z.nativeEnum(BuildingStatus).optional(),
    remarks: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const submitVisitSchema = z.object({
  progressStatus: z.nativeEnum(BuildingStatus).optional(),
  remarks: z.string().trim().max(1000).nullable().optional(),
});

export const listVisitsQuerySchema = paginationQuerySchema.extend({
  buildingId: z.string().uuid().optional(),
  siteId: z.string().uuid().optional(),
  visitorId: z.string().uuid().optional(),
  status: z.nativeEnum(VisitStatus).optional(),
});

export const createObservationSchema = z.object({
  equipmentType: z.nativeEnum(EquipmentType),
  make: z.string().trim().max(100).nullable().optional(),
  specification: z.string().trim().max(250).nullable().optional(),
  capacity: z.coerce.number().min(0).nullable().optional(),
  capacityUnit: z.string().trim().max(20).nullable().optional(),
  actualQuantity: z.number().int('Actual quantity must be an integer').min(0),
  remarks: z.string().trim().max(500).nullable().optional(),
});

export const updateObservationSchema = z
  .object({
    actualQuantity: z.number().int('Actual quantity must be an integer').min(0).nullable().optional(),
    remarks: z.string().trim().max(500).nullable().optional(),
    make: z.string().trim().max(100).nullable().optional(),
    specification: z.string().trim().max(250).nullable().optional(),
    capacity: z.coerce.number().min(0).nullable().optional(),
    capacityUnit: z.string().trim().max(20).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });
