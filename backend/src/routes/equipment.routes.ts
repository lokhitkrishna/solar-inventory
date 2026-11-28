import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  handleDeleteObservation,
  handleUpdateObservation,
} from '../controllers/visits.controller';
import { authenticate, requireRole } from '../middleware/auth';

export const equipmentRouter = Router();

equipmentRouter.use(authenticate);

equipmentRouter.patch('/:id', requireRole(Role.ADMIN, Role.VISITOR), handleUpdateObservation);
equipmentRouter.delete('/:id', requireRole(Role.ADMIN, Role.VISITOR), handleDeleteObservation);
