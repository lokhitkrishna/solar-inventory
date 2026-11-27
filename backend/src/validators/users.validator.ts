import { Role } from '@prisma/client';
import { z } from 'zod';
import { paginationQuerySchema } from './common.validator';

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z
    .string()
    .trim()
    .email('Valid email is required')
    .transform((val) => val.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.nativeEnum(Role),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
    role: z.nativeEnum(Role).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const userIdParamSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

export const listUsersQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  role: z.nativeEnum(Role).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});
