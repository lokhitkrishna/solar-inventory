import { NextFunction, Request, Response } from 'express';
import {
  createBuilding,
  getBuildingById,
  getBuildingOverview,
  listBuildings,
  updateBuilding,
} from '../services/buildings.service';
import { sendSuccess } from '../utils/response';
import {
  buildingIdParamSchema,
  createBuildingSchema,
  listBuildingsQuerySchema,
  siteIdNestedParamSchema,
  updateBuildingSchema,
} from '../validators/sites.validator';

export async function handleCreateBuilding(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { siteId } = siteIdNestedParamSchema.parse(req.params);
    const body = createBuildingSchema.parse(req.body);
    const building = await createBuilding(req.user!.id, siteId, body);
    sendSuccess(res, 'Building created', building, 201);
  } catch (err) {
    next(err);
  }
}

export async function handleListBuildings(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { siteId } = siteIdNestedParamSchema.parse(req.params);
    const query = listBuildingsQuerySchema.parse(req.query);
    const result = await listBuildings({ siteId, ...query });
    sendSuccess(res, 'Buildings retrieved', result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetBuildingById(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingIdParamSchema.parse(req.params);
    const building = await getBuildingById(id);
    sendSuccess(res, 'Building retrieved', building);
  } catch (err) {
    next(err);
  }
}

export async function handleGetBuildingOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingIdParamSchema.parse(req.params);
    const overview = await getBuildingOverview(id);
    sendSuccess(res, 'Building overview retrieved', overview);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateBuilding(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingIdParamSchema.parse(req.params);
    const body = updateBuildingSchema.parse(req.body);
    const building = await updateBuilding(req.user!.id, id, body);
    sendSuccess(res, 'Building updated', building);
  } catch (err) {
    next(err);
  }
}
