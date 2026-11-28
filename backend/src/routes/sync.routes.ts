import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  handleSyncPhotos,
  handleSyncStatus,
  handleSyncVisits,
} from '../controllers/sync.controller';
import { authenticate, requireRole } from '../middleware/auth';

export const syncRouter = Router();

syncRouter.use(authenticate);

syncRouter.post('/visits', requireRole(Role.ADMIN, Role.VISITOR), handleSyncVisits);
syncRouter.post('/photos', requireRole(Role.ADMIN, Role.VISITOR), handleSyncPhotos);
syncRouter.get('/status', handleSyncStatus);
