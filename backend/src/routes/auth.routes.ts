import { Router } from 'express';
import { googleLogin, login, logout, me, refresh } from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { loginRateLimiter, refreshRateLimiter } from '../middleware/rateLimiter';

export const authRouter = Router();

authRouter.post('/login', loginRateLimiter, login);
authRouter.post('/google', loginRateLimiter, googleLogin);
authRouter.post('/refresh', refreshRateLimiter, refresh);
authRouter.post('/logout', logout);
authRouter.get('/me', authenticate, me);
