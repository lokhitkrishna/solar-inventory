import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  buildBuildingExcel,
  buildSiteExcel,
  buildVisitExcel,
  getBuildingReport,
  getSiteReport,
  getVisitReport,
  streamBuildingPhotosZip,
} from '../services/reports.service';
import { sendSuccess } from '../utils/response';

const idParamSchema = z.object({ id: z.string().uuid('Invalid ID') });

export async function handleSiteReportJson(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const data = await getSiteReport(id);
    sendSuccess(res, 'Site report retrieved', data);
  } catch (err) {
    next(err);
  }
}

export async function handleBuildingReportJson(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const data = await getBuildingReport(id);
    sendSuccess(res, 'Building report retrieved', data);
  } catch (err) {
    next(err);
  }
}

export async function handleVisitReportJson(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const data = await getVisitReport(id);
    sendSuccess(res, 'Visit report retrieved', data);
  } catch (err) {
    next(err);
  }
}

export async function handleVisitReportExcel(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const { buffer, filename } = await buildVisitExcel(req.user!.id, id);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function handleBuildingReportExcel(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const { buffer, filename } = await buildBuildingExcel(req.user!.id, id);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function handleSiteReportExcel(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const { buffer, filename } = await buildSiteExcel(req.user!.id, id);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function handleBuildingPhotosZip(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    await streamBuildingPhotosZip(req.user!.id, id, res);
  } catch (err) {
    next(err);
  }
}
