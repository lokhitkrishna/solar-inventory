import archiver from 'archiver';
import ExcelJS from 'exceljs';
import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { writeAudit } from './audit.service';
import { getStoredObjectStream } from './storage.service';
import { computeVisitComparison } from './visits.service';

export function formatIST(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export async function getVisitReport(visitId: string) {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      visitor: { select: { id: true, name: true, email: true } },
      building: { include: { site: true } },
      planVersion: { select: { id: true, version: true } },
      observations: { orderBy: { createdAt: 'asc' } },
      _count: { select: { photos: true } },
    },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  return {
    visitId: visit.id,
    visitNumber: visit.visitNumber,
    visitDate: visit.visitDate,
    visitDateIST: formatIST(visit.visitDate),
    status: visit.status,
    progressStatus: visit.progressStatus,
    remarks: visit.remarks,
    visitor: visit.visitor,
    site: {
      id: visit.building.site.id,
      siteCode: visit.building.site.siteCode,
      institutionName: visit.building.site.institutionName,
      city: visit.building.site.city,
      state: visit.building.site.state,
    },
    building: {
      id: visit.building.id,
      buildingCode: visit.building.buildingCode,
      buildingName: visit.building.buildingName,
    },
    planVersion: visit.planVersion.version,
    photoCount: visit._count.photos,
    comparison: computeVisitComparison(visit.observations),
  };
}

export async function getBuildingReport(buildingId: string) {
  const building = await prisma.building.findUnique({
    where: { id: buildingId },
    include: {
      site: true,
      planVersions: {
        where: { isCurrent: true },
        include: { items: { orderBy: { sortOrder: 'asc' } } },
        take: 1,
      },
      visits: {
        orderBy: [{ visitDate: 'desc' }, { visitNumber: 'desc' }],
        include: {
          visitor: { select: { id: true, name: true } },
          observations: { orderBy: { createdAt: 'asc' } },
          _count: { select: { photos: true } },
        },
      },
      _count: { select: { photos: true } },
    },
  });

  if (!building) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }

  return {
    building: {
      id: building.id,
      buildingCode: building.buildingCode,
      buildingName: building.buildingName,
      status: building.status,
    },
    site: {
      id: building.site.id,
      siteCode: building.site.siteCode,
      institutionName: building.site.institutionName,
      city: building.site.city,
      state: building.site.state,
    },
    currentPlanVersion: building.planVersions[0]?.version ?? null,
    plannedItems: building.planVersions[0]?.items ?? [],
    totalPhotos: building._count.photos,
    visits: building.visits.map((v) => ({
      id: v.id,
      visitNumber: v.visitNumber,
      visitDate: v.visitDate,
      visitDateIST: formatIST(v.visitDate),
      status: v.status,
      progressStatus: v.progressStatus,
      visitor: v.visitor,
      photoCount: v._count.photos,
      comparison: computeVisitComparison(v.observations),
    })),
  };
}

export async function getSiteReport(siteId: string) {
  const site = await prisma.site.findUnique({
    where: { id: siteId },
    include: {
      buildings: {
        where: { archivedAt: null },
        orderBy: { buildingCode: 'asc' },
        include: {
          visits: {
            orderBy: [{ visitDate: 'desc' }, { visitNumber: 'desc' }],
            take: 1,
            include: {
              visitor: { select: { id: true, name: true } },
              observations: true,
            },
          },
          _count: { select: { visits: true, photos: true } },
        },
      },
    },
  });

  if (!site) {
    throw new AppError(404, 'SITE_NOT_FOUND', 'Site not found');
  }

  return {
    site: {
      id: site.id,
      siteCode: site.siteCode,
      institutionName: site.institutionName,
      city: site.city,
      state: site.state,
      status: site.status,
    },
    buildings: site.buildings.map((b) => {
      const latest = b.visits[0];
      return {
        id: b.id,
        buildingCode: b.buildingCode,
        buildingName: b.buildingName,
        status: b.status,
        visitCount: b._count.visits,
        photoCount: b._count.photos,
        latestVisit: latest
          ? {
              id: latest.id,
              visitNumber: latest.visitNumber,
              visitDateIST: formatIST(latest.visitDate),
              status: latest.status,
              visitorName: latest.visitor.name,
              completionPercentage: computeVisitComparison(latest.observations)
                .overallCompletionPercentage,
            }
          : null,
      };
    }),
  };
}

export async function buildVisitExcel(
  actorId: string,
  visitId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const report = await getVisitReport(visitId);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Visit Report');

  ws.addRow(['Solar Installation Visit Report']);
  ws.addRow(['Site', `${report.site.institutionName} (${report.site.siteCode})`]);
  ws.addRow(['Building', `${report.building.buildingCode} - ${report.building.buildingName}`]);
  ws.addRow(['Visit #', report.visitNumber, 'Status', report.status]);
  ws.addRow(['Visitor', report.visitor.name, 'Date (IST)', report.visitDateIST]);
  ws.addRow(['Overall Completion %', `${report.comparison.overallCompletionPercentage}%`]);
  ws.addRow([]);
  ws.addRow([
    'Equipment Type',
    'Make',
    'Specification',
    'Capacity',
    'Unit',
    'Planned Qty',
    'Actual Qty',
    'Remaining',
    'Completion %',
    'Remarks',
  ]);

  for (const item of report.comparison.items) {
    ws.addRow([
      item.equipmentType + (item.isExtra ? ' (Extra)' : ''),
      item.make ?? '',
      item.specification ?? '',
      item.capacity ?? '',
      item.capacityUnit ?? '',
      item.plannedQuantity,
      item.actualQuantity ?? 0,
      item.remainingQuantity,
      `${item.completionPercentage}%`,
      item.remarks ?? '',
    ]);
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  await writeAudit({
    userId: actorId,
    action: 'REPORT_EXPORTED',
    entityType: 'VISIT',
    entityId: visitId,
    changes: { format: 'xlsx' },
  });

  const filename = `${report.site.siteCode}_${report.building.buildingCode}_visit_${report.visitNumber}.xlsx`;
  return { buffer: Buffer.from(arrayBuffer), filename };
}

export async function buildBuildingExcel(
  actorId: string,
  buildingId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const report = await getBuildingReport(buildingId);

  const wb = new ExcelJS.Workbook();
  const summaryWs = wb.addWorksheet('Summary');
  summaryWs.addRow(['Building Solar Installation Report']);
  summaryWs.addRow(['Site', `${report.site.institutionName} (${report.site.siteCode})`]);
  summaryWs.addRow(['Building', `${report.building.buildingCode} - ${report.building.buildingName}`]);
  summaryWs.addRow(['Building Status', report.building.status]);
  summaryWs.addRow(['Current Plan Version', report.currentPlanVersion ?? 'None']);
  summaryWs.addRow(['Total Visits', report.visits.length, 'Total Photos', report.totalPhotos]);
  summaryWs.addRow([]);
  summaryWs.addRow([
    'Visit #',
    'Date (IST)',
    'Visitor',
    'Status',
    'Progress',
    'Planned',
    'Actual',
    'Completion %',
    'Photos',
  ]);

  for (const v of report.visits) {
    summaryWs.addRow([
      v.visitNumber,
      v.visitDateIST,
      v.visitor.name,
      v.status,
      v.progressStatus,
      v.comparison.totalPlanned,
      v.comparison.totalActual,
      `${v.comparison.overallCompletionPercentage}%`,
      v.photoCount,
    ]);
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  await writeAudit({
    userId: actorId,
    action: 'REPORT_EXPORTED',
    entityType: 'BUILDING',
    entityId: buildingId,
    changes: { format: 'xlsx' },
  });

  const filename = `${report.site.siteCode}_${report.building.buildingCode}_report.xlsx`;
  return { buffer: Buffer.from(arrayBuffer), filename };
}

export async function buildSiteExcel(
  actorId: string,
  siteId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const report = await getSiteReport(siteId);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Site Summary');
  ws.addRow(['Site Solar Installation Summary']);
  ws.addRow(['Institution', `${report.site.institutionName} (${report.site.siteCode})`]);
  ws.addRow(['Location', `${report.site.city}, ${report.site.state}`]);
  ws.addRow([]);
  ws.addRow([
    'Building Code',
    'Building Name',
    'Status',
    'Visits',
    'Photos',
    'Latest Visit #',
    'Latest Visit Date (IST)',
    'Latest Completion %',
  ]);

  for (const b of report.buildings) {
    ws.addRow([
      b.buildingCode,
      b.buildingName,
      b.status,
      b.visitCount,
      b.photoCount,
      b.latestVisit?.visitNumber ?? '',
      b.latestVisit?.visitDateIST ?? '',
      b.latestVisit ? `${b.latestVisit.completionPercentage}%` : '',
    ]);
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  await writeAudit({
    userId: actorId,
    action: 'REPORT_EXPORTED',
    entityType: 'SITE',
    entityId: siteId,
    changes: { format: 'xlsx' },
  });

  const filename = `${report.site.siteCode}_site_report.xlsx`;
  return { buffer: Buffer.from(arrayBuffer), filename };
}

export async function streamBuildingPhotosZip(
  actorId: string,
  buildingId: string,
  res: Response,
): Promise<void> {
  const building = await prisma.building.findUnique({
    where: { id: buildingId },
    include: {
      site: { select: { siteCode: true } },
      photos: {
        include: { visit: { select: { visitNumber: true } } },
        orderBy: { capturedAt: 'asc' },
      },
    },
  });

  if (!building) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }

  const filename = `${building.site.siteCode}_${building.buildingCode}_photos.zip`;
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.pipe(res);

  for (let i = 0; i < building.photos.length; i += 1) {
    const p = building.photos[i]!;
    try {
      const stream = await getStoredObjectStream(p.storageKey);
      const ext = p.mimeType === 'image/png' ? 'png' : p.mimeType === 'image/webp' ? 'webp' : 'jpg';
      const entryName = `visit_${p.visit.visitNumber}/${p.category}/${String(i + 1).padStart(3, '0')}_${p.id.slice(0, 8)}.${ext}`;
      archive.append(stream, { name: entryName });
    } catch {
      // Skip missing storage object so remaining photos still export
    }
  }

  await writeAudit({
    userId: actorId,
    action: 'REPORT_EXPORTED',
    entityType: 'BUILDING',
    entityId: buildingId,
    changes: { format: 'zip', photoCount: building.photos.length },
  });

  await archive.finalize();
}
