import { Prisma, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { hashPassword } from '../utils/password';
import { writeAudit } from './audit.service';

const userPublicSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof userPublicSelect }>;

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface UpdateUserInput {
  name?: string;
  role?: Role;
  password?: string;
}

export interface ListUsersParams {
  page: number;
  pageSize: number;
  search?: string;
  role?: Role;
  isActive?: boolean;
}

export async function createUser(actorId: string, input: CreateUserInput): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'A user with this email already exists');
  }

  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
      },
      select: userPublicSelect,
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: created.id,
        changes: { name: created.name, email: created.email, role: created.role },
      },
      tx,
    );

    return created;
  });
}

export async function listUsers(params: ListUsersParams): Promise<{
  items: PublicUser[];
  page: number;
  pageSize: number;
  total: number;
}> {
  const where: Prisma.UserWhereInput = {
    ...(params.role ? { role: params.role } : {}),
    ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
    ...(params.search
      ? {
          OR: [
            { name: { contains: params.search, mode: 'insensitive' } },
            { email: { contains: params.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: userPublicSelect,
      orderBy: { createdAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items,
    page: params.page,
    pageSize: params.pageSize,
    total,
  };
}

export async function getUserById(id: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: userPublicSelect,
  });

  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return user;
}

export async function updateUser(
  actorId: string,
  id: string,
  input: UpdateUserInput,
): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, role: true },
  });

  if (!existing) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const passwordHash = input.password ? await hashPassword(input.password) : undefined;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(passwordHash !== undefined ? { passwordHash } : {}),
      },
      select: userPublicSelect,
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'USER_UPDATED',
        entityType: 'USER',
        entityId: updated.id,
        changes: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.password !== undefined ? { passwordReset: true } : {}),
        },
      },
      tx,
    );

    return updated;
  });
}

export async function updateUserStatus(
  actorId: string,
  id: string,
  isActive: boolean,
): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({
    where: { id },
    select: { id: true, isActive: true },
  });

  if (!existing) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: { isActive },
      select: userPublicSelect,
    });

    if (!isActive) {
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await writeAudit(
      {
        userId: actorId,
        action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        entityType: 'USER',
        entityId: updated.id,
        changes: { previousIsActive: existing.isActive, isActive },
      },
      tx,
    );

    return updated;
  });
}
