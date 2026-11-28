import {
  BuildingStatus,
  EquipmentObservation,
  EquipmentType,
  Prisma,
  VisitStatus,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { assertOwner } from '../middleware/auth';
import { AppError } from '../utils/errors';
import { writeAudit } from './audit.service';

export interface ObservationComparison {
  observationId: string;
  planItemId: string | null;
  isExtra: boolean;
  equipmentType: EquipmentType;
  make: string | null;
  specification: string | null;
  capacity: number | null;
  capacityUnit: string | null;
  plannedQuantity: number;
  actualQuantity: number | null;
  remainingQuantity: number;
  completionPercentage: number;
  remarks: string | null;
}

export interface VisitComparisonSummary {
  totalPlanned: number;
  totalActual: number;
  totalRemaining: number;
  overallCompletionPercentage: number;
  items: ObservationComparison[];
}

export function computeVisitComparison(
  observations: EquipmentObservation[],
): VisitComparisonSummary {
  let totalPlanned = 0;
  let totalActual = 0;
  let totalActualCappedForPlan = 0;

  const items: ObservationComparison[] = observations.map((obs) => {
    const actual = obs.actualQuantity ?? 0;
    const planned = obs.plannedQuantity;
    const remaining = Math.max(0, planned - actual);
    const completionPercentage =
      planned > 0
        ? Math.min(100, Math.round((actual / planned) * 10000) / 100)
        : actual > 0
          ? 100
          : 0;

    totalPlanned += planned;
    totalActual += actual;
    if (planned > 0) {
      totalActualCappedForPlan += Math.min(planned, actual);
    }

    return {
      observationId: obs.id,
      planItemId: obs.planItemId,
      isExtra: obs.planItemId === null,
      equipmentType: obs.equipmentType,
      make: obs.make,
      specification: obs.specification,
      capacity: obs.capacity,
      capacityUnit: obs.capacityUnit,
      plannedQuantity: planned,
      actualQuantity: obs.actualQuantity,
      remainingQuantity: remaining,
      completionPercentage,
      remarks: obs.remarks,
    };
  });

  const totalRemaining = Math.max(0, totalPlanned - totalActualCappedForPlan);
  const overallCompletionPercentage =
    totalPlanned > 0
      ? Math.min(100, Math.round((totalActualCappedForPlan / totalPlanned) * 10000) / 100)
      : 0;

  return {
    totalPlanned,
    totalActual,
    totalRemaining,
    overallCompletionPercentage,
    items,
  };
}

function assertEditableDraftVisit(
  visit: { visitorId: string; status: VisitStatus },
  actorId: string,
): void {
  assertOwner(actorId, visit.visitorId);
  if (visit.status !== VisitStatus.DRAFT) {
    throw new AppError(400, 'VISIT_IMMUTABLE', 'Submitted visits cannot be modified');
  }
}

export async function createVisit(
  actorId: string,
  input: {
    buildingId: string;
    visitDate?: string;
    progressStatus?: BuildingStatus;
    remarks?: string | null;
    clientVisitId?: string;
    deviceId?: string;
  },
) {
  if (input.clientVisitId) {
    const existingByClientId = await prisma.visit.findUnique({
      where: { clientVisitId: input.clientVisitId },
      include: {
        observations: { orderBy: { createdAt: 'asc' } },
        planVersion: { include: { items: { orderBy: { sortOrder: 'asc' } } } },
      },
    });
    if (existingByClientId) {
      return {
        ...existingByClientId,
        comparison: computeVisitComparison(existingByClientId.observations),
      };
    }
  }

  const building = await prisma.building.findUnique({
    where: { id: input.buildingId },
    select: { id: true, archivedAt: true },
  });
  if (!building) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }
  if (building.archivedAt !== null) {
    throw new AppError(400, 'BUILDING_ARCHIVED', 'Cannot start a visit for an archived building');
  }

  const currentPlan = await prisma.planVersion.findFirst({
    where: { buildingId: input.buildingId, isCurrent: true },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  });

  if (!currentPlan) {
    throw new AppError(
      400,
      'NO_PLAN_EXISTS',
      'Cannot start a visit before a planned installation exists for this building',
    );
  }

  const visit = await prisma.$transaction(
    async (tx) => {
      const agg = await tx.visit.aggregate({
        where: { buildingId: input.buildingId },
        _max: { visitNumber: true },
      });
      const nextVisitNumber = (agg._max.visitNumber ?? 0) + 1;

      return tx.visit.create({
        data: {
          buildingId: input.buildingId,
          visitorId: actorId,
          planVersionId: currentPlan.id,
          visitNumber: nextVisitNumber,
          visitDate: input.visitDate ? new Date(input.visitDate) : new Date(),
          status: VisitStatus.DRAFT,
          progressStatus: input.progressStatus ?? BuildingStatus.IN_PROGRESS,
          remarks: input.remarks ?? null,
          clientVisitId: input.clientVisitId ?? null,
          deviceId: input.deviceId ?? null,
          observations: {
            create: currentPlan.items.map((item) => ({
              planItemId: item.id,
              equipmentType: item.equipmentType,
              make: item.make,
              specification: item.specification,
              capacity: item.capacity,
              capacityUnit: item.capacityUnit,
              plannedQuantity: item.quantity,
              actualQuantity: null,
            })),
          },
        },
        include: {
          observations: { orderBy: { createdAt: 'asc' } },
          planVersion: { include: { items: { orderBy: { sortOrder: 'asc' } } } },
          visitor: { select: { id: true, name: true, email: true } },
          building: { include: { site: true } },
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  return {
    ...visit,
    comparison: computeVisitComparison(visit.observations),
  };
}

export async function listVisits(params: {
  page: number;
  pageSize: number;
  buildingId?: string;
  siteId?: string;
  visitorId?: string;
  status?: VisitStatus;
}) {
  const where: Prisma.VisitWhereInput = {
    ...(params.buildingId ? { buildingId: params.buildingId } : {}),
    ...(params.visitorId ? { visitorId: params.visitorId } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.siteId ? { building: { siteId: params.siteId } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.visit.findMany({
      where,
      include: {
        visitor: { select: { id: true, name: true, email: true } },
        building: {
          select: {
            id: true,
            buildingCode: true,
            buildingName: true,
            site: { select: { id: true, siteCode: true, institutionName: true } },
          },
        },
        observations: true,
      },
      orderBy: [{ visitDate: 'desc' }, { visitNumber: 'desc' }],
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.visit.count({ where }),
  ]);

  const items = rows.map(({ observations, ...visit }) => ({
    ...visit,
    comparisonSummary: {
      ...computeVisitComparison(observations),
      items: undefined,
    },
  }));

  return {
    items,
    page: params.page,
    pageSize: params.pageSize,
    total,
  };
}

export async function listBuildingVisits(
  buildingId: string,
  params: { page: number; pageSize: number; status?: VisitStatus },
) {
  const building = await prisma.building.findUnique({
    where: { id: buildingId },
    select: { id: true },
  });
  if (!building) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }

  return listVisits({
    page: params.page,
    pageSize: params.pageSize,
    buildingId,
    status: params.status,
  });
}

export async function getVisitById(id: string) {
  const visit = await prisma.visit.findUnique({
    where: { id },
    include: {
      visitor: { select: { id: true, name: true, email: true, role: true } },
      building: { include: { site: true } },
      planVersion: { include: { items: { orderBy: { sortOrder: 'asc' } } } },
      observations: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  return {
    ...visit,
    comparison: computeVisitComparison(visit.observations),
  };
}

export async function getVisitComparison(id: string) {
  const visit = await prisma.visit.findUnique({
    where: { id },
    include: {
      visitor: { select: { id: true, name: true } },
      building: {
        select: {
          id: true,
          buildingCode: true,
          buildingName: true,
          site: { select: { id: true, siteCode: true, institutionName: true } },
        },
      },
      planVersion: { select: { id: true, version: true } },
      observations: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  return {
    visitId: visit.id,
    visitNumber: visit.visitNumber,
    visitDate: visit.visitDate,
    status: visit.status,
    progressStatus: visit.progressStatus,
    visitor: visit.visitor,
    building: visit.building,
    planVersion: visit.planVersion,
    ...computeVisitComparison(visit.observations),
  };
}

export async function updateVisit(
  actorId: string,
  id: string,
  input: {
    visitDate?: string;
    progressStatus?: BuildingStatus;
    remarks?: string | null;
  },
) {
  const existing = await prisma.visit.findUnique({
    where: { id },
    select: { id: true, visitorId: true, status: true },
  });

  if (!existing) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  assertEditableDraftVisit(existing, actorId);

  const updated = await prisma.visit.update({
    where: { id },
    data: {
      ...(input.visitDate !== undefined ? { visitDate: new Date(input.visitDate) } : {}),
      ...(input.progressStatus !== undefined ? { progressStatus: input.progressStatus } : {}),
      ...(input.remarks !== undefined ? { remarks: input.remarks } : {}),
    },
    include: {
      observations: { orderBy: { createdAt: 'asc' } },
    },
  });

  return {
    ...updated,
    comparison: computeVisitComparison(updated.observations),
  };
}

export async function submitVisit(
  actorId: string,
  id: string,
  input: { progressStatus?: BuildingStatus; remarks?: string | null },
) {
  const existing = await prisma.visit.findUnique({
    where: { id },
    include: { observations: true },
  });

  if (!existing) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  assertEditableDraftVisit(existing, actorId);

  const missingActual = existing.observations.some((obs) => obs.actualQuantity === null);
  if (missingActual) {
    throw new AppError(
      400,
      'INCOMPLETE_OBSERVATIONS',
      'All equipment observations must have an actual quantity before submitting',
    );
  }

  const nextProgressStatus = input.progressStatus ?? existing.progressStatus;
  const submitted = await prisma.$transaction(async (tx) => {
    const updatedVisit = await tx.visit.update({
      where: { id },
      data: {
        status: VisitStatus.SUBMITTED,
        submittedAt: new Date(),
        progressStatus: nextProgressStatus,
        ...(input.remarks !== undefined ? { remarks: input.remarks } : {}),
      },
      include: {
        observations: { orderBy: { createdAt: 'asc' } },
        visitor: { select: { id: true, name: true, email: true } },
        building: { include: { site: true } },
      },
    });

    await tx.building.update({
      where: { id: existing.buildingId },
      data: { status: nextProgressStatus },
    });

    await writeAudit(
      {
        userId: actorId,
        action: 'VISIT_SUBMITTED',
        entityType: 'VISIT',
        entityId: updatedVisit.id,
        changes: {
          buildingId: updatedVisit.buildingId,
          visitNumber: updatedVisit.visitNumber,
          progressStatus: updatedVisit.progressStatus,
        },
      },
      tx,
    );

    return updatedVisit;
  });

  return {
    ...submitted,
    comparison: computeVisitComparison(submitted.observations),
  };
}

export async function listVisitObservations(visitId: string) {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    select: { id: true },
  });
  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  return prisma.equipmentObservation.findMany({
    where: { visitId },
    orderBy: { createdAt: 'asc' },
  });
}

export async function addExtraObservation(
  actorId: string,
  visitId: string,
  input: {
    equipmentType: EquipmentType;
    make?: string | null;
    specification?: string | null;
    capacity?: number | null;
    capacityUnit?: string | null;
    actualQuantity: number;
    remarks?: string | null;
  },
) {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    select: { id: true, visitorId: true, status: true },
  });
  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  assertEditableDraftVisit(visit, actorId);

  return prisma.equipmentObservation.create({
    data: {
      visitId,
      planItemId: null,
      equipmentType: input.equipmentType,
      make: input.make ?? null,
      specification: input.specification ?? null,
      capacity: input.capacity ?? null,
      capacityUnit: input.capacityUnit ?? null,
      plannedQuantity: 0,
      actualQuantity: input.actualQuantity,
      remarks: input.remarks ?? null,
    },
  });
}

export async function updateObservation(
  actorId: string,
  observationId: string,
  input: {
    actualQuantity?: number | null;
    remarks?: string | null;
    make?: string | null;
    specification?: string | null;
    capacity?: number | null;
    capacityUnit?: string | null;
  },
) {
  const obs = await prisma.equipmentObservation.findUnique({
    where: { id: observationId },
    include: { visit: { select: { id: true, visitorId: true, status: true } } },
  });
  if (!obs) {
    throw new AppError(404, 'OBSERVATION_NOT_FOUND', 'Equipment observation not found');
  }

  assertEditableDraftVisit(obs.visit, actorId);

  const isExtra = obs.planItemId === null;
  return prisma.equipmentObservation.update({
    where: { id: observationId },
    data: {
      ...(input.actualQuantity !== undefined ? { actualQuantity: input.actualQuantity } : {}),
      ...(input.remarks !== undefined ? { remarks: input.remarks } : {}),
      ...(isExtra && input.make !== undefined ? { make: input.make } : {}),
      ...(isExtra && input.specification !== undefined
        ? { specification: input.specification }
        : {}),
      ...(isExtra && input.capacity !== undefined ? { capacity: input.capacity } : {}),
      ...(isExtra && input.capacityUnit !== undefined
        ? { capacityUnit: input.capacityUnit }
        : {}),
    },
  });
}

export async function deleteObservation(actorId: string, observationId: string) {
  const obs = await prisma.equipmentObservation.findUnique({
    where: { id: observationId },
    include: { visit: { select: { id: true, visitorId: true, status: true } } },
  });
  if (!obs) {
    throw new AppError(404, 'OBSERVATION_NOT_FOUND', 'Equipment observation not found');
  }

  assertEditableDraftVisit(obs.visit, actorId);

  if (obs.planItemId !== null) {
    throw new AppError(
      400,
      'CANNOT_DELETE_PLANNED_OBSERVATION',
      'Planned equipment observations cannot be deleted',
    );
  }

  await prisma.equipmentObservation.delete({ where: { id: observationId } });
}
