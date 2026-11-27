import { BuildingStatus, Prisma, Site, SiteStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { writeAudit } from './audit.service';

export interface ProgressSummary {
  NOT_STARTED: number;
  IN_PROGRESS: number;
  COMPLETED: number;
  ON_HOLD: number;
}

export interface SiteWithSummary extends Site {
  buildingCount: number;
  progressSummary: ProgressSummary;
}

export interface CreateSiteInput {
  siteCode: string;
  institutionName: string;
  address?: string | null;
  city: string;
  state: string;
  latitude?: number | null;
  longitude?: number | null;
  status?: SiteStatus;
}

export interface UpdateSiteInput {
  siteCode?: string;
  institutionName?: string;
  address?: string | null;
  city?: string;
  state?: string;
  latitude?: number | null;
  longitude?: number | null;
  status?: SiteStatus;
}

export interface ListSitesParams {
  page: number;
  pageSize: number;
  search?: string;
  status?: SiteStatus;
  includeArchived?: boolean;
}

function emptyProgressSummary(): ProgressSummary {
  return {
    NOT_STARTED: 0,
    IN_PROGRESS: 0,
    COMPLETED: 0,
    ON_HOLD: 0,
  };
}

function summarizeBuildings(buildings: { status: BuildingStatus }[]): {
  buildingCount: number;
  progressSummary: ProgressSummary;
} {
  const progressSummary = emptyProgressSummary();
  for (const b of buildings) {
    progressSummary[b.status] += 1;
  }
  return {
    buildingCount: buildings.length,
    progressSummary,
  };
}

export async function createSite(actorId: string, input: CreateSiteInput): Promise<Site> {
  const existing = await prisma.site.findUnique({
    where: { siteCode: input.siteCode },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(409, 'SITE_CODE_EXISTS', `Site code "${input.siteCode}" already exists`);
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.site.create({
      data: {
        siteCode: input.siteCode,
        institutionName: input.institutionName,
        address: input.address ?? null,
        city: input.city,
        state: input.state,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        status: input.status ?? SiteStatus.ACTIVE,
        createdById: actorId,
      },
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'SITE_CREATED',
        entityType: 'SITE',
        entityId: created.id,
        changes: { siteCode: created.siteCode, institutionName: created.institutionName },
      },
      tx,
    );

    return created;
  });
}

export async function listSites(params: ListSitesParams): Promise<{
  items: SiteWithSummary[];
  page: number;
  pageSize: number;
  total: number;
}> {
  const where: Prisma.SiteWhereInput = {
    ...(params.includeArchived ? {} : { archivedAt: null }),
    ...(params.status ? { status: params.status } : {}),
    ...(params.search
      ? {
          OR: [
            { institutionName: { contains: params.search, mode: 'insensitive' } },
            { siteCode: { contains: params.search, mode: 'insensitive' } },
            { city: { contains: params.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.site.findMany({
      where,
      include: {
        buildings: {
          where: { archivedAt: null },
          select: { status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.site.count({ where }),
  ]);

  const items: SiteWithSummary[] = rows.map(({ buildings, ...site }) => ({
    ...site,
    ...summarizeBuildings(buildings),
  }));

  return {
    items,
    page: params.page,
    pageSize: params.pageSize,
    total,
  };
}

export async function getSiteById(id: string): Promise<SiteWithSummary> {
  const row = await prisma.site.findUnique({
    where: { id },
    include: {
      buildings: {
        where: { archivedAt: null },
        select: { status: true },
      },
    },
  });

  if (!row) {
    throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
  }

  const { buildings, ...site } = row;
  return {
    ...site,
    ...summarizeBuildings(buildings),
  };
}

export async function updateSite(
  actorId: string,
  id: string,
  input: UpdateSiteInput,
): Promise<Site> {
  const existing = await prisma.site.findUnique({
    where: { id },
    select: { id: true, siteCode: true },
  });

  if (!existing) {
    throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
  }

  if (input.siteCode && input.siteCode !== existing.siteCode) {
    const dup = await prisma.site.findUnique({
      where: { siteCode: input.siteCode },
      select: { id: true },
    });
    if (dup) {
      throw new AppError(
        409,
        'SITE_CODE_EXISTS',
        `Site code "${input.siteCode}" already exists`,
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.site.update({
      where: { id },
      data: {
        ...(input.siteCode !== undefined ? { siteCode: input.siteCode } : {}),
        ...(input.institutionName !== undefined
          ? { institutionName: input.institutionName }
          : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
        ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'SITE_UPDATED',
        entityType: 'SITE',
        entityId: updated.id,
        changes: input as unknown as Prisma.InputJsonValue,
      },
      tx,
    );

    return updated;
  });
}

export async function archiveSite(actorId: string, id: string): Promise<Site> {
  const existing = await prisma.site.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
  }

  if (existing.archivedAt) {
    return existing;
  }

  return prisma.$transaction(async (tx) => {
    const archived = await tx.site.update({
      where: { id },
      data: { archivedAt: new Date() },
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'SITE_ARCHIVED',
        entityType: 'SITE',
        entityId: archived.id,
        changes: { siteCode: archived.siteCode, archivedAt: archived.archivedAt?.toISOString() },
      },
      tx,
    );

    return archived;
  });
}
