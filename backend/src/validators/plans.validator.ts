import { EquipmentType } from '@prisma/client';
import { z } from 'zod';

export const buildingPlanParamSchema = z.object({
  id: z.string().uuid('Invalid building ID'),
});

export const buildingPlanVersionParamSchema = z.object({
  id: z.string().uuid('Invalid building ID'),
  version: z.coerce.number().int().min(1, 'Version must be >= 1'),
});

const rawPlanItemSchema = z.object({
  equipmentType: z.nativeEnum(EquipmentType),
  make: z.string().trim().max(100).nullable().optional(),
  specification: z.string().trim().max(250).nullable().optional(),
  capacity: z.coerce.number().min(0, 'Capacity must be >= 0').nullable().optional(),
  capacityUnit: z.string().trim().max(20).nullable().optional(),
  quantity: z.number().int('Quantity must be an integer').min(0, 'Quantity must be >= 0'),
  sortOrder: z.number().int().min(0).optional(),
});

export const planItemInputSchema = rawPlanItemSchema.transform((item) => {
  let capacityUnit = item.capacityUnit ?? null;
  if (!capacityUnit) {
    if (item.equipmentType === EquipmentType.MODULE) {
      capacityUnit = 'Wp';
    } else if (item.equipmentType === EquipmentType.INVERTER) {
      capacityUnit = 'kW';
    }
  }
  return {
    ...item,
    make: item.make ?? null,
    specification: item.specification ?? null,
    capacity: item.capacity ?? null,
    capacityUnit,
  };
});

export const createPlanSchema = z.object({
  changeNote: z.string().trim().max(500).optional(),
  items: z
    .array(planItemInputSchema)
    .min(1, 'At least one equipment item is required')
    .max(100, 'Maximum 100 items allowed per plan'),
});

export const revisePlanSchema = z.object({
  changeNote: z
    .string()
    .trim()
    .min(2, 'Reason for change is required')
    .max(500),
  items: z
    .array(planItemInputSchema)
    .min(1, 'At least one equipment item is required')
    .max(100, 'Maximum 100 items allowed per plan'),
});
