import { NextFunction, Request, Response } from 'express';
import {
  getDashboardProgress,
  getDashboardRecentVisits,
  getDashboardSites,
  getDashboardSummary,
} from '../services/dashboard.service';
import { sendSuccess } from '../utils/response';

export async function handleDashboardSummary(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getDashboardSummary();
    sendSuccess(res, 'Dashboard summary retrieved', data);
  } catch (err) {
    next(err);
  }
}

export async function handleDashboardSites(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getDashboardSites();
    sendSuccess(res, 'Dashboard sites retrieved', data);
  } catch (err) {
    next(err);
  }
}

export async function handleDashboardRecentVisits(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawLimit = Number(req.query.limit ?? 10);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 10;
    const data = await getDashboardRecentVisits(limit);
    sendSuccess(res, 'Recent visits retrieved', data);
  } catch (err) {
    next(err);
  }
}

export async function handleDashboardProgress(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getDashboardProgress();
    sendSuccess(res, 'Dashboard progress retrieved', data);
  } catch (err) {
    next(err);
  }
}
