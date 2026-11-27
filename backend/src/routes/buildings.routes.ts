import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  handleGetBuildingById,
  handleGetBuildingOverview,
  handleUpdateBuilding,
} from '../controllers/buildings.controller';
import { authenticate, requireRole } from '../middleware/auth';

export const buildingsRouter = Router();

buildingsRouter.use(authenticate);

buildingsRouter.get('/:id', handleGetBuildingById);
buildingsRouter.patch('/:id', requireRole(Role.ADMIN), handleUpdateBuilding);
buildingsRouter.get('/:id/overview', handleGetBuildingOverview);
