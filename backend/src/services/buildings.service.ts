import { Building, BuildingStatus, Prisma, Site, VisitStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { writeAudit } from './audit.service';
import { getPlanSummaryForOverview, OverviewPlanSummary } from './plans.service';
import { computeVisitComparison } from './visits.service';

export interface BuildingListItem extends Building {
  lastVisitDate: string | null;
}

export interface LatestVisitOverview {
  id: string;
  visitNumber: number;
  visitDate: Date;
  status: VisitStatus;
  progressStatus: BuildingStatus;
  visitor: { id: string; name: string };
  overallCompletionPercentage: number;
}

export interface BuildingOverview {
  building: Building;
  site: Site;
  plan: OverviewPlanSummary | null;
  latestVisit: LatestVisitOverview | null;
  visitCount: number;
}

export interface CreateBuildingInput {
  buildingCode: string;
  buildingName: string;
  description?: string | null;
  status?: BuildingStatus;
}

export interface UpdateBuildingInput {
  buildingCode?: string;
  buildingName?: string;
  description?: string | null;
  status?: BuildingStatus;
}

export interface ListBuildingsParams {
  siteId: string;
  page: number;
  pageSize: number;
  search?: string;
  status?: BuildingStatus;
  includeArchived?: boolean;
}

export async function createBuilding(
  actorId: string,
  siteId: string,
  input: CreateBuildingInput,
): Promise<Building> {
  const site = await prisma.site.findUnique({
    where: { id: siteId },
    select: { id: true, archivedAt: true },
  });

  if (!site) {
    throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
  }

  if (site.archivedAt !== null) {
    throw new AppError(
      400,
      'SITE_ARCHIVED',
      'Cannot create a building under an archived site',
    );
  }

  const existing = await prisma.building.findUnique({
    where: {
      siteId_buildingCode: {
        siteId,
        buildingCode: input.buildingCode,
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      409,
      'BUILDING_CODE_EXISTS',
      `Building code "${input.buildingCode}" already exists in this site`,
    );
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.building.create({
      data: {
        siteId,
        buildingCode: input.buildingCode,
        buildingName: input.buildingName,
        description: input.description ?? null,
        status: input.status ?? BuildingStatus.NOT_STARTED,
      },
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'BUILDING_CREATED',
        entityType: 'BUILDING',
        entityId: created.id,
        changes: {
          siteId,
          buildingCode: created.buildingCode,
          buildingName: created.buildingName,
        },
      },
      tx,
    );

    return created;
  });
}

export async function listBuildings(params: ListBuildingsParams): Promise<{
  items: BuildingListItem[];
  page: number;
  pageSize: number;
  total: number;
}> {
  const site = await prisma.site.findUnique({
    where: { id: params.siteId },
    select: { id: true },
  });

  if (!site) {
    throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
  }

  const where: Prisma.BuildingWhereInput = {
    siteId: params.siteId,
    ...(params.includeArchived ? {} : { archivedAt: null }),
    ...(params.status ? { status: params.status } : {}),
    ...(params.search
      ? {
          OR: [
            { buildingName: { contains: params.search, mode: 'insensitive' } },
            { buildingCode: { contains: params.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.building.findMany({
      where,
      include: {
        visits: {
          orderBy: [{ visitDate: 'desc' }, { visitNumber: 'desc' }],
          take: 1,
          select: { visitDate: true },
        },
      },
      orderBy: { buildingCode: 'asc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.building.count({ where }),
  ]);

  const items: BuildingListItem[] = rows.map(({ visits, ...b }) => ({
    ...b,
    lastVisitDate: visits[0]?.visitDate.toISOString() ?? null,
  }));

  return {
    items,
    page: params.page,
    pageSize: params.pageSize,
    total,
  };
}

export async function getBuildingById(id: string): Promise<BuildingListItem> {
  const building = await prisma.building.findUnique({
    where: { id },
  });

  if (!building) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }

  return {
    ...building,
    lastVisitDate: null,
  };
}

export async function getBuildingOverview(id: string): Promise<BuildingOverview> {
  const row = await prisma.building.findUnique({
    where: { id },
    include: { site: true },
  });

  if (!row) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }

  const { site, ...building } = row;
  const [plan, visitCount, latestVisitRow] = await Promise.all([
    getPlanSummaryForOverview(id),
    prisma.visit.count({ where: { buildingId: id } }),
    prisma.visit.findFirst({
      where: { buildingId: id },
      orderBy: [{ visitDate: 'desc' }, { visitNumber: 'desc' }],
      include: {
        visitor: { select: { id: true, name: true } },
        observations: true,
      },
    }),
  ]);

  const latestVisit: LatestVisitOverview | null = latestVisitRow
    ? {
        id: latestVisitRow.id,
        visitNumber: latestVisitRow.visitNumber,
        visitDate: latestVisitRow.visitDate,
        status: latestVisitRow.status,
        progressStatus: latestVisitRow.progressStatus,
        visitor: latestVisitRow.visitor,
        overallCompletionPercentage: computeVisitComparison(latestVisitRow.observations)
          .overallCompletionPercentage,
      }
    : null;

  return {
    building,
    site,
    plan,
    latestVisit,
    visitCount,
  };
}

export async function updateBuilding(
  actorId: string,
  id: string,
  input: UpdateBuildingInput,
): Promise<Building> {
  const existing = await prisma.building.findUnique({
    where: { id },
    select: { id: true, siteId: true, buildingCode: true },
  });

  if (!existing) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }

  if (input.buildingCode && input.buildingCode !== existing.buildingCode) {
    const dup = await prisma.building.findUnique({
      where: {
        siteId_buildingCode: {
          siteId: existing.siteId,
          buildingCode: input.buildingCode,
        },
      },
      select: { id: true },
    });

    if (dup) {
      throw new AppError(
        409,
        'BUILDING_CODE_EXISTS',
        `Building code "${input.buildingCode}" already exists in this site`,
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.building.update({
      where: { id },
      data: {
        ...(input.buildingCode !== undefined ? { buildingCode: input.buildingCode } : {}),
        ...(input.buildingName !== undefined ? { buildingName: input.buildingName } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'BUILDING_UPDATED',
        entityType: 'BUILDING',
        entityId: updated.id,
        changes: input as unknown as Prisma.InputJsonValue,
      },
      tx,
    );

    return updated;
  });
}
