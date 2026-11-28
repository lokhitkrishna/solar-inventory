import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  handleGetBuildingById,
  handleGetBuildingOverview,
  handleUpdateBuilding,
} from '../controllers/buildings.controller';
import { handleListBuildingPhotos } from '../controllers/photos.controller';
import {
  handleCreatePlan,
  handleGetCurrentPlan,
  handleGetPlanHistory,
  handleGetPlanVersion,
  handleRevisePlan,
} from '../controllers/plans.controller';
import { handleListBuildingVisits } from '../controllers/visits.controller';
import { authenticate, requireRole } from '../middleware/auth';

export const buildingsRouter = Router();

buildingsRouter.use(authenticate);

buildingsRouter.get('/:id', handleGetBuildingById);
buildingsRouter.patch('/:id', requireRole(Role.ADMIN), handleUpdateBuilding);
buildingsRouter.get('/:id/overview', handleGetBuildingOverview);

buildingsRouter.post('/:id/planned-installation', requireRole(Role.ADMIN), handleCreatePlan);
buildingsRouter.get('/:id/planned-installation', handleGetCurrentPlan);
buildingsRouter.patch('/:id/planned-installation', requireRole(Role.ADMIN), handleRevisePlan);
buildingsRouter.get('/:id/planned-installation/history', handleGetPlanHistory);
buildingsRouter.get('/:id/planned-installation/versions/:version', handleGetPlanVersion);
buildingsRouter.get('/:id/visits', handleListBuildingVisits);
buildingsRouter.get('/:id/photos', handleListBuildingPhotos);
