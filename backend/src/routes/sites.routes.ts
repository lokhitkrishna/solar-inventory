import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  handleCreateBuilding,
  handleListBuildings,
} from '../controllers/buildings.controller';
import {
  handleArchiveSite,
  handleCreateSite,
  handleGetSiteById,
  handleListSites,
  handleUpdateSite,
} from '../controllers/sites.controller';
import { authenticate, requireRole } from '../middleware/auth';

export const sitesRouter = Router();

sitesRouter.use(authenticate);

sitesRouter.post('/', requireRole(Role.ADMIN), handleCreateSite);
sitesRouter.get('/', handleListSites);
sitesRouter.get('/:id', handleGetSiteById);
sitesRouter.patch('/:id', requireRole(Role.ADMIN), handleUpdateSite);
sitesRouter.delete('/:id', requireRole(Role.ADMIN), handleArchiveSite);

sitesRouter.post('/:siteId/buildings', requireRole(Role.ADMIN), handleCreateBuilding);
sitesRouter.get('/:siteId/buildings', handleListBuildings);
