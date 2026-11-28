import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  handleConfirmPhoto,
  handleListVisitPhotos,
  handleRequestUploadUrl,
} from '../controllers/photos.controller';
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

visitsRouter.post(
  '/:id/photos/upload-url',
  requireRole(Role.ADMIN, Role.VISITOR),
  handleRequestUploadUrl,
);
visitsRouter.post(
  '/:id/photos/confirm',
  requireRole(Role.ADMIN, Role.VISITOR),
  handleConfirmPhoto,
);
visitsRouter.get('/:id/photos', handleListVisitPhotos);
