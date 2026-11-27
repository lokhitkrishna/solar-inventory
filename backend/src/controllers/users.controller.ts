import { NextFunction, Request, Response } from 'express';
import {
  createUser,
  getUserById,
  listUsers,
  updateUser,
  updateUserStatus,
} from '../services/users.service';
import { sendSuccess } from '../utils/response';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from '../validators/users.validator';

export async function handleCreateUser(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = createUserSchema.parse(req.body);
    const user = await createUser(req.user!.id, body);
    sendSuccess(res, 'User created', user, 201);
  } catch (err) {
    next(err);
  }
}

export async function handleListUsers(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = listUsersQuerySchema.parse(req.query);
    const result = await listUsers(query);
    sendSuccess(res, 'Users retrieved', result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetUserById(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const user = await getUserById(id);
    sendSuccess(res, 'User retrieved', user);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateUser(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const body = updateUserSchema.parse(req.body);
    const user = await updateUser(req.user!.id, id, body);
    sendSuccess(res, 'User updated', user);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateUserStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const body = updateUserStatusSchema.parse(req.body);
    const user = await updateUserStatus(req.user!.id, id, body.isActive);
    sendSuccess(res, 'User status updated', user);
  } catch (err) {
    next(err);
  }
}
