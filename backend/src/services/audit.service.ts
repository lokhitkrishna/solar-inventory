import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma';

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface AuditInput {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  changes?: Prisma.InputJsonValue;
}

export async function writeAudit(input: AuditInput, db: DbClient = prisma): Promise<void> {
  await db.auditLog.create({
    data: {
      userId: input.userId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      changes: input.changes,
    },
  });
}
