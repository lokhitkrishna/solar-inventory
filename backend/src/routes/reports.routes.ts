import { Router } from 'express';
import {
  handleBuildingPhotosZip,
  handleBuildingReportExcel,
  handleBuildingReportJson,
  handleSiteReportExcel,
  handleSiteReportJson,
  handleVisitReportExcel,
  handleVisitReportJson,
} from '../controllers/reports.controller';
import { authenticate } from '../middleware/auth';

export const reportsRouter = Router();

reportsRouter.use(authenticate);

reportsRouter.get('/sites/:id', handleSiteReportJson);
reportsRouter.get('/buildings/:id', handleBuildingReportJson);
reportsRouter.get('/visits/:id', handleVisitReportJson);

reportsRouter.get('/sites/:id/excel', handleSiteReportExcel);
reportsRouter.get('/buildings/:id/excel', handleBuildingReportExcel);
reportsRouter.get('/visits/:id/excel', handleVisitReportExcel);
reportsRouter.get('/buildings/:id/photos', handleBuildingPhotosZip);
