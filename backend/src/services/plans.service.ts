import { EquipmentType, PlanItem, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { writeAudit } from './audit.service';

export interface PlanItemInput {
  equipmentType: EquipmentType;
  make: string | null;
  specification: string | null;
  capacity: number | null;
  capacityUnit: string | null;
  quantity: number;
  sortOrder?: number;
}

export interface GroupedPlanItems {
  MODULE: PlanItem[];
  INVERTER: PlanItem[];
  ACDB: PlanItem[];
  OTHER: PlanItem[];
}

export interface PlanDiffSummary {
  added: number;
  removed: number;
  changed: number;
  previousVersion: number;
  newVersion: number;
}

export interface PlanVersionDto {
  id: string;
  buildingId: string;
  version: number;
  isCurrent: boolean;
  changeNote: string | null;
  createdBy: { id: string; name: string };
  createdAt: Date;
  items: PlanItem[];
  grouped: GroupedPlanItems;
  diffSummary?: PlanDiffSummary;
}

export interface OverviewPlanSummary {
  version: number;
  createdAt: Date;
  totalsByType: Record<EquipmentType, { rowCount: number; totalQuantity: number }>;
  items: PlanItem[];
}

function groupPlanItems(items: PlanItem[]): GroupedPlanItems {
  const grouped: GroupedPlanItems = {
    MODULE: [],
    INVERTER: [],
    ACDB: [],
    OTHER: [],
  };
  for (const item of items) {
    grouped[item.equipmentType].push(item);
  }
  return grouped;
}

function itemSignature(item: {
  equipmentType: EquipmentType;
  make: string | null;
  specification: string | null;
  capacity: number | null;
  capacityUnit: string | null;
}): string {
  return [
    item.equipmentType,
    item.make ?? '',
    item.specification ?? '',
    item.capacity ?? '',
    item.capacityUnit ?? '',
  ].join('|');
}

function computeDiffSummary(
  prevItems: PlanItem[],
  nextItems: PlanItemInput[],
  previousVersion: number,
  newVersion: number,
): PlanDiffSummary {
  const prevMap = new Map<string, number>();
  for (const item of prevItems) {
    const key = itemSignature(item);
    prevMap.set(key, (prevMap.get(key) ?? 0) + item.quantity);
  }

  const nextMap = new Map<string, number>();
  for (const item of nextItems) {
    const key = itemSignature(item);
    nextMap.set(key, (nextMap.get(key) ?? 0) + item.quantity);
  }

  let added = 0;
  let removed = 0;
  let changed = 0;

  for (const [key, nextQty] of nextMap.entries()) {
    const prevQty = prevMap.get(key);
    if (prevQty === undefined) {
      added += 1;
    } else if (prevQty !== nextQty) {
      changed += 1;
    }
  }

  for (const key of prevMap.keys()) {
    if (!nextMap.has(key)) {
      removed += 1;
    }
  }

  return { added, removed, changed, previousVersion, newVersion };
}

async function ensureBuildingExists(buildingId: string): Promise<void> {
  const building = await prisma.building.findUnique({
    where: { id: buildingId },
    select: { id: true },
  });
  if (!building) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }
}

export async function createPlan(
  actorId: string,
  buildingId: string,
  input: { changeNote?: string; items: PlanItemInput[] },
): Promise<PlanVersionDto> {
  await ensureBuildingExists(buildingId);

  const existing = await prisma.planVersion.findFirst({
    where: { buildingId },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      409,
      'PLAN_ALREADY_EXISTS',
      'Planned installation already exists. Use PATCH to create a new version.',
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const version = await tx.planVersion.create({
      data: {
        buildingId,
        version: 1,
        isCurrent: true,
        changeNote: input.changeNote ?? 'Initial planned installation',
        createdById: actorId,
        items: {
          create: input.items.map((item, idx) => ({
            equipmentType: item.equipmentType,
            make: item.make,
            specification: item.specification,
            capacity: item.capacity,
            capacityUnit: item.capacityUnit,
            quantity: item.quantity,
            sortOrder: item.sortOrder ?? idx,
          })),
        },
      },
      include: {
        createdBy: { select: { id: true, name: true } },
        items: { orderBy: { sortOrder: 'asc' } },
      },
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'PLAN_CREATED',
        entityType: 'PLAN_VERSION',
        entityId: version.id,
        changes: {
          buildingId,
          version: 1,
          itemCount: version.items.length,
        },
      },
      tx,
    );

    return version;
  });

  return {
    id: created.id,
    buildingId: created.buildingId,
    version: created.version,
    isCurrent: created.isCurrent,
    changeNote: created.changeNote,
    createdBy: created.createdBy,
    createdAt: created.createdAt,
    items: created.items,
    grouped: groupPlanItems(created.items),
  };
}

export async function getCurrentPlan(buildingId: string): Promise<PlanVersionDto> {
  await ensureBuildingExists(buildingId);

  const current = await prisma.planVersion.findFirst({
    where: { buildingId, isCurrent: true },
    include: {
      createdBy: { select: { id: true, name: true } },
      items: { orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!current) {
    throw new AppError(404, 'PLAN_NOT_FOUND', 'No planned installation found for this building');
  }

  return {
    id: current.id,
    buildingId: current.buildingId,
    version: current.version,
    isCurrent: current.isCurrent,
    changeNote: current.changeNote,
    createdBy: current.createdBy,
    createdAt: current.createdAt,
    items: current.items,
    grouped: groupPlanItems(current.items),
  };
}

export async function revisePlan(
  actorId: string,
  buildingId: string,
  input: { changeNote: string; items: PlanItemInput[] },
): Promise<PlanVersionDto> {
  await ensureBuildingExists(buildingId);

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const current = await tx.planVersion.findFirst({
          where: { buildingId, isCurrent: true },
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        });

        if (!current) {
          throw new AppError(
            404,
            'PLAN_NOT_FOUND',
            'No existing plan found. Use POST to create version 1 first.',
          );
        }

        const updatedOld = await tx.planVersion.updateMany({
          where: { id: current.id, isCurrent: true },
          data: { isCurrent: false },
        });

        if (updatedOld.count === 0) {
          throw new AppError(
            409,
            'PLAN_CONFLICT',
            'Plan was modified concurrently. Please reload and try again.',
          );
        }

        const nextVersionNumber = current.version + 1;
        const diffSummary = computeDiffSummary(
          current.items,
          input.items,
          current.version,
          nextVersionNumber,
        );

        const nextVersion = await tx.planVersion.create({
          data: {
            buildingId,
            version: nextVersionNumber,
            isCurrent: true,
            changeNote: input.changeNote,
            createdById: actorId,
            items: {
              create: input.items.map((item, idx) => ({
                equipmentType: item.equipmentType,
                make: item.make,
                specification: item.specification,
                capacity: item.capacity,
                capacityUnit: item.capacityUnit,
                quantity: item.quantity,
                sortOrder: item.sortOrder ?? idx,
              })),
            },
          },
          include: {
            createdBy: { select: { id: true, name: true } },
            items: { orderBy: { sortOrder: 'asc' } },
          },
        });

        await writeAudit(
          {
            userId: actorId,
            action: 'PLAN_REVISED',
            entityType: 'PLAN_VERSION',
            entityId: nextVersion.id,
            changes: {
              buildingId,
              changeNote: input.changeNote,
              ...diffSummary,
            } as unknown as Prisma.InputJsonValue,
          },
          tx,
        );

        return { nextVersion, diffSummary };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return {
      id: result.nextVersion.id,
      buildingId: result.nextVersion.buildingId,
      version: result.nextVersion.version,
      isCurrent: result.nextVersion.isCurrent,
      changeNote: result.nextVersion.changeNote,
      createdBy: result.nextVersion.createdBy,
      createdAt: result.nextVersion.createdAt,
      items: result.nextVersion.items,
      grouped: groupPlanItems(result.nextVersion.items),
      diffSummary: result.diffSummary,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      (err.code === 'P2002' || err.code === 'P2034')
    ) {
      throw new AppError(
        409,
        'PLAN_CONFLICT',
        'Concurrent plan revision detected. Please reload and try again.',
      );
    }
    throw err;
  }
}

export async function getPlanHistory(buildingId: string) {
  await ensureBuildingExists(buildingId);

  const versions = await prisma.planVersion.findMany({
    where: { buildingId },
    include: {
      createdBy: { select: { id: true, name: true } },
      items: { select: { equipmentType: true, quantity: true } },
    },
    orderBy: { version: 'desc' },
  });

  return versions.map((v) => {
    const counts: Record<EquipmentType, number> = {
      MODULE: 0,
      INVERTER: 0,
      ACDB: 0,
      OTHER: 0,
    };
    for (const item of v.items) {
      counts[item.equipmentType] += item.quantity;
    }

    return {
      id: v.id,
      buildingId: v.buildingId,
      version: v.version,
      isCurrent: v.isCurrent,
      changeNote: v.changeNote,
      createdBy: v.createdBy,
      createdAt: v.createdAt,
      itemRowCount: v.items.length,
      quantityByType: counts,
    };
  });
}

export async function getPlanVersion(
  buildingId: string,
  versionNumber: number,
): Promise<PlanVersionDto> {
  await ensureBuildingExists(buildingId);

  const version = await prisma.planVersion.findUnique({
    where: {
      buildingId_version: {
        buildingId,
        version: versionNumber,
      },
    },
    include: {
      createdBy: { select: { id: true, name: true } },
      items: { orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!version) {
    throw new AppError(404, 'PLAN_VERSION_NOT_FOUND', `Plan version ${versionNumber} not found`);
  }

  return {
    id: version.id,
    buildingId: version.buildingId,
    version: version.version,
    isCurrent: version.isCurrent,
    changeNote: version.changeNote,
    createdBy: version.createdBy,
    createdAt: version.createdAt,
    items: version.items,
    grouped: groupPlanItems(version.items),
  };
}

export async function getPlanSummaryForOverview(
  buildingId: string,
): Promise<OverviewPlanSummary | null> {
  const current = await prisma.planVersion.findFirst({
    where: { buildingId, isCurrent: true },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  });

  if (!current) {
    return null;
  }

  const totalsByType: Record<EquipmentType, { rowCount: number; totalQuantity: number }> = {
    MODULE: { rowCount: 0, totalQuantity: 0 },
    INVERTER: { rowCount: 0, totalQuantity: 0 },
    ACDB: { rowCount: 0, totalQuantity: 0 },
    OTHER: { rowCount: 0, totalQuantity: 0 },
  };

  for (const item of current.items) {
    totalsByType[item.equipmentType].rowCount += 1;
    totalsByType[item.equipmentType].totalQuantity += item.quantity;
  }

  return {
    version: current.version,
    createdAt: current.createdAt,
    totalsByType,
    items: current.items,
  };
}
