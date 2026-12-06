import { NextFunction, Request, Response } from 'express';
import { loginUser, loginWithGoogle, logoutSession, refreshSession } from '../services/auth.service';
import { sendSuccess } from '../utils/response';
import { googleLoginSchema, loginSchema, logoutSchema, refreshSchema } from '../validators/auth.validator';

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = loginSchema.parse(req.body);
    const result = await loginUser(body.email, body.password, body.deviceId);
    sendSuccess(res, 'Login successful', result);
  } catch (err) {
    next(err);
  }
}

export async function googleLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = googleLoginSchema.parse(req.body);
    const result = await loginWithGoogle(body.idToken, body.deviceId);
    sendSuccess(res, 'Login successful', result);
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = refreshSchema.parse(req.body);
    const result = await refreshSession(body.refreshToken, body.deviceId);
    sendSuccess(res, 'Session refreshed', result);
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = logoutSchema.parse(req.body);
    await logoutSession(body.refreshToken);
    sendSuccess(res, 'Logged out', null);
  } catch (err) {
    next(err);
  }
}

export function me(req: Request, res: Response): void {
  sendSuccess(res, 'Current user', { user: req.user });
}
