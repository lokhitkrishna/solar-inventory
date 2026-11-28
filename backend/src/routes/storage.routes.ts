import express, { NextFunction, Request, Response, Router } from 'express';
import { env } from '../config/env';
import {
  resolveSafeLocalPath,
  saveLocalObject,
  verifyLocalToken,
} from '../services/storage.service';
import { AppError } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { ALLOWED_PHOTO_MIME_TYPES } from '../validators/photos.validator';

export const storageRouter = Router();

storageRouter.put(
  '/upload',
  express.raw({ type: [...ALLOWED_PHOTO_MIME_TYPES, 'application/octet-stream'], limit: '11mb' }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      const payload = verifyLocalToken(token);
      if (payload.action !== 'upload') {
        throw new AppError(403, 'FORBIDDEN', 'Invalid upload token');
      }

      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        throw new AppError(400, 'EMPTY_UPLOAD', 'Photo binary body is required');
      }
      if (body.length > env.MAX_PHOTO_BYTES) {
        throw new AppError(400, 'FILE_TOO_LARGE', 'Photo exceeds maximum allowed size');
      }

      await saveLocalObject(payload.storageKey, body);
      sendSuccess(res, 'File uploaded', { storageKey: payload.storageKey, size: body.length });
    } catch (err) {
      next(err);
    }
  },
);

storageRouter.get('/download', (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const payload = verifyLocalToken(token);
    if (payload.action !== 'download') {
      throw new AppError(403, 'FORBIDDEN', 'Invalid download token');
    }

    const filePath = resolveSafeLocalPath(payload.storageKey);
    res.sendFile(filePath, (err) => {
      if (err) {
        next(new AppError(404, 'FILE_NOT_FOUND', 'Photo file not found'));
      }
    });
  } catch (err) {
    next(err);
  }
});
