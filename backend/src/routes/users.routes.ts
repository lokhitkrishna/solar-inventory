import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  handleCreateUser,
  handleGetUserById,
  handleListUsers,
  handleUpdateUser,
  handleUpdateUserStatus,
} from '../controllers/users.controller';
import { authenticate, requireRole } from '../middleware/auth';

export const usersRouter = Router();

usersRouter.use(authenticate, requireRole(Role.ADMIN));

usersRouter.post('/', handleCreateUser);
usersRouter.get('/', handleListUsers);
usersRouter.get('/:id', handleGetUserById);
usersRouter.patch('/:id', handleUpdateUser);
usersRouter.patch('/:id/status', handleUpdateUserStatus);
