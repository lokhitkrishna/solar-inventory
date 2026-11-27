import { Router } from 'express';
import { authRouter } from './auth.routes';
import { buildingsRouter } from './buildings.routes';
import { healthRouter } from './health.routes';
import { sitesRouter } from './sites.routes';
import { usersRouter } from './users.routes';

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use('/sites', sitesRouter);
apiRouter.use('/buildings', buildingsRouter);
