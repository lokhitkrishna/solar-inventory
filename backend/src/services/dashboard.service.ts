import { BuildingStatus, EquipmentType, VisitStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { computeVisitComparison } from './visits.service';

export async function getDashboardSummary() {
  const [
    siteCount,
    buildingCounts,
    submittedVisitCount,
    draftVisitCount,
    photoCount,
  ] = await Promise.all([
    prisma.site.count({ where: { archivedAt: null } }),
    prisma.building.groupBy({
      by: ['status'],
      where: { archivedAt: null, site: { archivedAt: null } },
      _count: { _all: true },
    }),
    prisma.visit.count({ where: { status: VisitStatus.SUBMITTED } }),
    prisma.visit.count({ where: { status: VisitStatus.DRAFT } }),
    prisma.photo.count(),
  ]);

  const buildingStatusCounts: Record<BuildingStatus, number> = {
    NOT_STARTED: 0,
    IN_PROGRESS: 0,
    COMPLETED: 0,
    ON_HOLD: 0,
  };

  let buildingCount = 0;
  for (const row of buildingCounts) {
    buildingStatusCounts[row.status] = row._count._all;
    buildingCount += row._count._all;
  }

  return {
    siteCount,
    buildingCount,
    buildingStatusCounts,
    visitCount: submittedVisitCount + draftVisitCount,
    submittedVisitCount,
    draftVisitCount,
    photoCount,
  };
}

export async function getDashboardSites() {
  const sites = await prisma.site.findMany({
    where: { archivedAt: null },
    include: {
      buildings: {
        where: { archivedAt: null },
        include: {
          visits: {
            orderBy: [{ visitDate: 'desc' }, { visitNumber: 'desc' }],
            take: 1,
            select: { visitDate: true, status: true },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return sites.map((s) => {
    const completedBuildings = s.buildings.filter(
      (b) => b.status === BuildingStatus.COMPLETED,
    ).length;
    const inProgressBuildings = s.buildings.filter(
      (b) => b.status === BuildingStatus.IN_PROGRESS,
    ).length;

    let latestVisitDate: Date | null = null;
    for (const b of s.buildings) {
      const d = b.visits[0]?.visitDate;
      if (d && (!latestVisitDate || d > latestVisitDate)) {
        latestVisitDate = d;
      }
    }

    return {
      id: s.id,
      siteCode: s.siteCode,
      institutionName: s.institutionName,
      city: s.city,
      state: s.state,
      status: s.status,
      buildingCount: s.buildings.length,
      completedBuildings,
      inProgressBuildings,
      latestVisitDate,
    };
  });
}

export async function getDashboardRecentVisits(limit = 10) {
  const visits = await prisma.visit.findMany({
    take: Math.min(Math.max(1, limit), 50),
    orderBy: [{ visitDate: 'desc' }, { createdAt: 'desc' }],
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
      observations: true,
    },
  });

  return visits.map(({ observations, ...v }) => ({
    ...v,
    overallCompletionPercentage: computeVisitComparison(observations)
      .overallCompletionPercentage,
  }));
}

export async function getDashboardProgress() {
  const buildings = await prisma.building.findMany({
    where: { archivedAt: null, site: { archivedAt: null } },
    include: {
      planVersions: {
        where: { isCurrent: true },
        include: { items: true },
        take: 1,
      },
      visits: {
        where: { status: VisitStatus.SUBMITTED },
        orderBy: [{ visitDate: 'desc' }, { visitNumber: 'desc' }],
        include: { observations: true },
        take: 1,
      },
    },
  });

  const totalsByType: Record<
    EquipmentType,
    { planned: number; actual: number; completionPercentage: number }
  > = {
    MODULE: { planned: 0, actual: 0, completionPercentage: 0 },
    INVERTER: { planned: 0, actual: 0, completionPercentage: 0 },
    ACDB: { planned: 0, actual: 0, completionPercentage: 0 },
    OTHER: { planned: 0, actual: 0, completionPercentage: 0 },
  };

  for (const b of buildings) {
    const plan = b.planVersions[0];
    if (plan) {
      for (const item of plan.items) {
        totalsByType[item.equipmentType].planned += item.quantity;
      }
    }
    const latestSubmitted = b.visits[0];
    if (latestSubmitted) {
      for (const obs of latestSubmitted.observations) {
        totalsByType[obs.equipmentType].actual += obs.actualQuantity ?? 0;
      }
    }
  }

  for (const type of Object.keys(totalsByType) as EquipmentType[]) {
    const entry = totalsByType[type];
    entry.completionPercentage =
      entry.planned > 0
        ? Math.min(100, Math.round((entry.actual / entry.planned) * 10000) / 100)
        : 0;
  }

  return totalsByType;
}
