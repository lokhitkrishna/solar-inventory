import { NextFunction, Request, Response } from 'express';
import { checkHealth } from '../services/health.service';
import { sendSuccess } from '../utils/response';

export async function getHealth(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const health = await checkHealth();
    const statusCode = health.db === 'up' ? 200 : 503;
    sendSuccess(res, 'Health check', health, statusCode);
  } catch (err) {
    next(err);
  }
}
