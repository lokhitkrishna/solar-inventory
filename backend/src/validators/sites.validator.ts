import { BuildingStatus, SiteStatus } from '@prisma/client';
import { z } from 'zod';
import { paginationQuerySchema } from './common.validator';

export const siteIdParamSchema = z.object({
  id: z.string().uuid('Invalid site ID'),
});

export const siteIdNestedParamSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
});

export const buildingIdParamSchema = z.object({
  id: z.string().uuid('Invalid building ID'),
});

const optionalLatSchema = z.coerce.number().min(-90).max(90).nullable().optional();
const optionalLngSchema = z.coerce.number().min(-180).max(180).nullable().optional();

export const createSiteSchema = z.object({
  siteCode: z
    .string()
    .trim()
    .min(2, 'Site code must be at least 2 characters')
    .max(32)
    .transform((v) => v.toUpperCase()),
  institutionName: z.string().trim().min(2, 'Institution name is required').max(200),
  address: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  latitude: optionalLatSchema,
  longitude: optionalLngSchema,
  status: z.nativeEnum(SiteStatus).optional(),
});

export const updateSiteSchema = z
  .object({
    siteCode: z
      .string()
      .trim()
      .min(2)
      .max(32)
      .transform((v) => v.toUpperCase())
      .optional(),
    institutionName: z.string().trim().min(2).max(200).optional(),
    address: z.string().trim().max(300).nullable().optional(),
    city: z.string().trim().min(2).max(100).optional(),
    state: z.string().trim().min(2).max(100).optional(),
    latitude: optionalLatSchema,
    longitude: optionalLngSchema,
    status: z.nativeEnum(SiteStatus).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const listSitesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: z.nativeEnum(SiteStatus).optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const createBuildingSchema = z.object({
  buildingCode: z
    .string()
    .trim()
    .min(1, 'Building code is required')
    .max(32)
    .transform((v) => v.toUpperCase()),
  buildingName: z.string().trim().min(2, 'Building name is required').max(200),
  description: z.string().trim().max(500).nullable().optional(),
  status: z.nativeEnum(BuildingStatus).optional(),
});

export const updateBuildingSchema = z
  .object({
    buildingCode: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .transform((v) => v.toUpperCase())
      .optional(),
    buildingName: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    status: z.nativeEnum(BuildingStatus).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const listBuildingsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: z.nativeEnum(BuildingStatus).optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
