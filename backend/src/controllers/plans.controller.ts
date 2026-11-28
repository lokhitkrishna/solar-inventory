import { NextFunction, Request, Response } from 'express';
import {
  createPlan,
  getCurrentPlan,
  getPlanHistory,
  getPlanVersion,
  revisePlan,
} from '../services/plans.service';
import { sendSuccess } from '../utils/response';
import {
  buildingPlanParamSchema,
  buildingPlanVersionParamSchema,
  createPlanSchema,
  revisePlanSchema,
} from '../validators/plans.validator';

export async function handleCreatePlan(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingPlanParamSchema.parse(req.params);
    const body = createPlanSchema.parse(req.body);
    const plan = await createPlan(req.user!.id, id, body);
    sendSuccess(res, 'Planned installation created', plan, 201);
  } catch (err) {
    next(err);
  }
}

export async function handleGetCurrentPlan(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingPlanParamSchema.parse(req.params);
    const plan = await getCurrentPlan(id);
    sendSuccess(res, 'Planned installation retrieved', plan);
  } catch (err) {
    next(err);
  }
}

export async function handleRevisePlan(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingPlanParamSchema.parse(req.params);
    const body = revisePlanSchema.parse(req.body);
    const plan = await revisePlan(req.user!.id, id, body);
    sendSuccess(res, 'Planned installation revised', plan);
  } catch (err) {
    next(err);
  }
}

export async function handleGetPlanHistory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingPlanParamSchema.parse(req.params);
    const history = await getPlanHistory(id);
    sendSuccess(res, 'Planned installation history retrieved', history);
  } catch (err) {
    next(err);
  }
}

export async function handleGetPlanVersion(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id, version } = buildingPlanVersionParamSchema.parse(req.params);
    const plan = await getPlanVersion(id, version);
    sendSuccess(res, 'Planned installation version retrieved', plan);
  } catch (err) {
    next(err);
  }
}
