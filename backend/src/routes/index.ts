import { Router } from 'express';
import { authRouter } from './auth.routes';
import { buildingsRouter } from './buildings.routes';
import { dashboardRouter } from './dashboard.routes';
import { equipmentRouter } from './equipment.routes';
import { healthRouter } from './health.routes';
import { photosRouter } from './photos.routes';
import { reportsRouter } from './reports.routes';
import { sitesRouter } from './sites.routes';
import { storageRouter } from './storage.routes';
import { syncRouter } from './sync.routes';
import { usersRouter } from './users.routes';
import { visitsRouter } from './visits.routes';

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use('/sites', sitesRouter);
apiRouter.use('/buildings', buildingsRouter);
apiRouter.use('/visits', visitsRouter);
apiRouter.use('/equipment', equipmentRouter);
apiRouter.use('/photos', photosRouter);
apiRouter.use('/storage', storageRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/sync', syncRouter);
