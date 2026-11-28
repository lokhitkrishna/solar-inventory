import { NextFunction, Request, Response } from 'express';
import {
  confirmPhotoUpload,
  deletePhoto,
  listBuildingPhotos,
  listVisitPhotos,
  requestPhotoUploadUrl,
} from '../services/photos.service';
import { sendSuccess } from '../utils/response';
import { paginationQuerySchema } from '../validators/common.validator';
import {
  buildingPhotoParamSchema,
  confirmPhotoSchema,
  photoIdParamSchema,
  requestUploadUrlSchema,
  visitPhotoParamSchema,
} from '../validators/photos.validator';

function getApiBaseUrl(req: Request): string {
  const host = req.get('host') ?? 'localhost:4000';
  return `${req.protocol}://${host}/api/v1`;
}

export async function handleRequestUploadUrl(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitPhotoParamSchema.parse(req.params);
    const body = requestUploadUrlSchema.parse(req.body);
    const result = await requestPhotoUploadUrl(req.user!.id, id, body, getApiBaseUrl(req));
    sendSuccess(res, 'Upload URL generated', result);
  } catch (err) {
    next(err);
  }
}

export async function handleConfirmPhoto(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitPhotoParamSchema.parse(req.params);
    const body = confirmPhotoSchema.parse(req.body);
    const photo = await confirmPhotoUpload(req.user!.id, id, body, getApiBaseUrl(req));
    sendSuccess(res, 'Photo confirmed', photo, 201);
  } catch (err) {
    next(err);
  }
}

export async function handleListVisitPhotos(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitPhotoParamSchema.parse(req.params);
    const photos = await listVisitPhotos(id, getApiBaseUrl(req));
    sendSuccess(res, 'Visit photos retrieved', photos);
  } catch (err) {
    next(err);
  }
}

export async function handleListBuildingPhotos(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingPhotoParamSchema.parse(req.params);
    const query = paginationQuerySchema.parse(req.query);
    const result = await listBuildingPhotos(id, query, getApiBaseUrl(req));
    sendSuccess(res, 'Building photos retrieved', result);
  } catch (err) {
    next(err);
  }
}

export async function handleDeletePhoto(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = photoIdParamSchema.parse(req.params);
    await deletePhoto(req.user!.id, id);
    sendSuccess(res, 'Photo deleted', null);
  } catch (err) {
    next(err);
  }
}
