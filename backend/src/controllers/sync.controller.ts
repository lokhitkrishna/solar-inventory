import { NextFunction, Request, Response } from 'express';
import { getSyncStatus, syncPhotosBatch, syncVisitsBatch } from '../services/sync.service';
import { sendSuccess } from '../utils/response';
import { syncPhotosSchema, syncVisitsSchema } from '../validators/sync.validator';

function getApiBaseUrl(req: Request): string {
  const host = req.get('host') ?? 'localhost:4000';
  return `${req.protocol}://${host}/api/v1`;
}

export async function handleSyncVisits(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = syncVisitsSchema.parse(req.body);
    const results = await syncVisitsBatch(req.user!.id, body.visits);
    sendSuccess(res, 'Visits sync processed', { results });
  } catch (err) {
    next(err);
  }
}

export async function handleSyncPhotos(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = syncPhotosSchema.parse(req.body);
    const results = await syncPhotosBatch(req.user!.id, body.photos, getApiBaseUrl(req));
    sendSuccess(res, 'Photos sync processed', { results });
  } catch (err) {
    next(err);
  }
}

export async function handleSyncStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = await getSyncStatus(req.user!.id);
    sendSuccess(res, 'Sync status retrieved', status);
  } catch (err) {
    next(err);
  }
}
