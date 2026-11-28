import { NextFunction, Request, Response } from 'express';
import {
  addExtraObservation,
  createVisit,
  deleteObservation,
  getVisitById,
  getVisitComparison,
  listBuildingVisits,
  listVisitObservations,
  listVisits,
  submitVisit,
  updateObservation,
  updateVisit,
} from '../services/visits.service';
import { sendSuccess } from '../utils/response';
import { paginationQuerySchema } from '../validators/common.validator';
import {
  buildingVisitsParamSchema,
  createObservationSchema,
  createVisitSchema,
  listVisitsQuerySchema,
  observationIdParamSchema,
  submitVisitSchema,
  updateObservationSchema,
  updateVisitSchema,
  visitIdParamSchema,
} from '../validators/visits.validator';

export async function handleCreateVisit(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = createVisitSchema.parse(req.body);
    const visit = await createVisit(req.user!.id, body);
    sendSuccess(res, 'Visit draft created', visit, 201);
  } catch (err) {
    next(err);
  }
}

export async function handleListVisits(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = listVisitsQuerySchema.parse(req.query);
    const result = await listVisits(query);
    sendSuccess(res, 'Visits retrieved', result);
  } catch (err) {
    next(err);
  }
}

export async function handleListBuildingVisits(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = buildingVisitsParamSchema.parse(req.params);
    const query = paginationQuerySchema.parse(req.query);
    const result = await listBuildingVisits(id, query);
    sendSuccess(res, 'Building visits retrieved', result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetVisitById(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitIdParamSchema.parse(req.params);
    const visit = await getVisitById(id);
    sendSuccess(res, 'Visit retrieved', visit);
  } catch (err) {
    next(err);
  }
}

export async function handleGetVisitComparison(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitIdParamSchema.parse(req.params);
    const comparison = await getVisitComparison(id);
    sendSuccess(res, 'Visit comparison retrieved', comparison);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateVisit(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitIdParamSchema.parse(req.params);
    const body = updateVisitSchema.parse(req.body);
    const visit = await updateVisit(req.user!.id, id, body);
    sendSuccess(res, 'Visit updated', visit);
  } catch (err) {
    next(err);
  }
}

export async function handleSubmitVisit(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitIdParamSchema.parse(req.params);
    const body = submitVisitSchema.parse(req.body ?? {});
    const visit = await submitVisit(req.user!.id, id, body);
    sendSuccess(res, 'Visit submitted', visit);
  } catch (err) {
    next(err);
  }
}

export async function handleListVisitObservations(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitIdParamSchema.parse(req.params);
    const items = await listVisitObservations(id);
    sendSuccess(res, 'Equipment observations retrieved', items);
  } catch (err) {
    next(err);
  }
}

export async function handleAddExtraObservation(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = visitIdParamSchema.parse(req.params);
    const body = createObservationSchema.parse(req.body);
    const obs = await addExtraObservation(req.user!.id, id, body);
    sendSuccess(res, 'Extra equipment observation added', obs, 201);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateObservation(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = observationIdParamSchema.parse(req.params);
    const body = updateObservationSchema.parse(req.body);
    const obs = await updateObservation(req.user!.id, id, body);
    sendSuccess(res, 'Equipment observation updated', obs);
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteObservation(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = observationIdParamSchema.parse(req.params);
    await deleteObservation(req.user!.id, id);
    sendSuccess(res, 'Equipment observation deleted', null);
  } catch (err) {
    next(err);
  }
}
