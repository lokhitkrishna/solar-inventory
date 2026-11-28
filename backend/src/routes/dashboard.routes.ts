import { Router } from 'express';
import {
  handleDashboardProgress,
  handleDashboardRecentVisits,
  handleDashboardSites,
  handleDashboardSummary,
} from '../controllers/dashboard.controller';
import { authenticate } from '../middleware/auth';

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);

dashboardRouter.get('/summary', handleDashboardSummary);
dashboardRouter.get('/sites', handleDashboardSites);
dashboardRouter.get('/recent-visits', handleDashboardRecentVisits);
dashboardRouter.get('/progress', handleDashboardProgress);
