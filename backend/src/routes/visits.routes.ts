import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  handleAddExtraObservation,
  handleCreateVisit,
  handleGetVisitById,
  handleGetVisitComparison,
  handleListVisitObservations,
  handleListVisits,
  handleSubmitVisit,
  handleUpdateVisit,
} from '../controllers/visits.controller';
import { authenticate, requireRole } from '../middleware/auth';

export const visitsRouter = Router();

visitsRouter.use(authenticate);

visitsRouter.post('/', requireRole(Role.ADMIN, Role.VISITOR), handleCreateVisit);
visitsRouter.get('/', handleListVisits);
visitsRouter.get('/:id', handleGetVisitById);
visitsRouter.patch('/:id', requireRole(Role.ADMIN, Role.VISITOR), handleUpdateVisit);
visitsRouter.post('/:id/submit', requireRole(Role.ADMIN, Role.VISITOR), handleSubmitVisit);
visitsRouter.get('/:id/comparison', handleGetVisitComparison);

visitsRouter.post(
  '/:id/equipment',
  requireRole(Role.ADMIN, Role.VISITOR),
  handleAddExtraObservation,
);
visitsRouter.get('/:id/equipment', handleListVisitObservations);
