import { Role } from '@prisma/client';
import { Router } from 'express';
import { handleDeletePhoto } from '../controllers/photos.controller';
import { authenticate, requireRole } from '../middleware/auth';

export const photosRouter = Router();

photosRouter.use(authenticate);

photosRouter.delete('/:id', requireRole(Role.ADMIN, Role.VISITOR), handleDeletePhoto);
