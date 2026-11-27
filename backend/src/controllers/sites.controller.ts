import { NextFunction, Request, Response } from 'express';
import {
  archiveSite,
  createSite,
  getSiteById,
  listSites,
  updateSite,
} from '../services/sites.service';
import { sendSuccess } from '../utils/response';
import {
  createSiteSchema,
  listSitesQuerySchema,
  siteIdParamSchema,
  updateSiteSchema,
} from '../validators/sites.validator';

export async function handleCreateSite(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = createSiteSchema.parse(req.body);
    const site = await createSite(req.user!.id, body);
    sendSuccess(res, 'Site created', site, 201);
  } catch (err) {
    next(err);
  }
}

export async function handleListSites(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = listSitesQuerySchema.parse(req.query);
    const result = await listSites(query);
    sendSuccess(res, 'Sites retrieved', result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetSiteById(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = siteIdParamSchema.parse(req.params);
    const site = await getSiteById(id);
    sendSuccess(res, 'Site retrieved', site);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateSite(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = siteIdParamSchema.parse(req.params);
    const body = updateSiteSchema.parse(req.body);
    const site = await updateSite(req.user!.id, id, body);
    sendSuccess(res, 'Site updated', site);
  } catch (err) {
    next(err);
  }
}

export async function handleArchiveSite(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = siteIdParamSchema.parse(req.params);
    const site = await archiveSite(req.user!.id, id);
    sendSuccess(res, 'Site archived', site);
  } catch (err) {
    next(err);
  }
}
