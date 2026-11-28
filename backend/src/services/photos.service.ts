import crypto from 'crypto';
import { Photo, PhotoCategory, VisitStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { assertOwner } from '../middleware/auth';
import { AppError } from '../utils/errors';
import {
  createPresignedDownloadUrl,
  createPresignedUploadUrl,
  deleteStoredObject,
  verifyObjectExists,
} from './storage.service';

export interface PhotoWithUrl extends Photo {
  downloadUrl: string;
}

function getExtensionForMime(mimeType: string): string {
  switch (mimeType) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return 'jpg';
  }
}

async function attachDownloadUrl(photo: Photo, baseUrl: string): Promise<PhotoWithUrl> {
  const downloadUrl = await createPresignedDownloadUrl({
    storageKey: photo.storageKey,
    baseUrl,
  });
  return { ...photo, downloadUrl };
}

export async function requestPhotoUploadUrl(
  actorId: string,
  visitId: string,
  input: { mimeType: string; fileSize: number; category: PhotoCategory },
  baseUrl: string,
) {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    select: { id: true, visitorId: true, status: true },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  assertOwner(actorId, visit.visitorId);
  if (visit.status !== VisitStatus.DRAFT) {
    throw new AppError(400, 'VISIT_IMMUTABLE', 'Cannot add photos to a submitted visit');
  }

  if (input.fileSize > env.MAX_PHOTO_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'Photo exceeds maximum allowed size');
  }

  const ext = getExtensionForMime(input.mimeType);
  const storageKey = `visits/${visitId}/${crypto.randomUUID()}.${ext}`;
  const { uploadUrl, expiresInSeconds } = await createPresignedUploadUrl({
    storageKey,
    mimeType: input.mimeType,
    fileSize: input.fileSize,
    baseUrl,
  });

  return {
    storageKey,
    uploadUrl,
    method: 'PUT' as const,
    expiresInSeconds,
  };
}

export async function confirmPhotoUpload(
  actorId: string,
  visitId: string,
  input: {
    storageKey: string;
    category: PhotoCategory;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    capturedAt: string;
    fileSize: number;
    mimeType: string;
    width?: number | null;
    height?: number | null;
    clientPhotoId?: string;
  },
  baseUrl: string,
): Promise<PhotoWithUrl> {
  if (input.clientPhotoId) {
    const existing = await prisma.photo.findUnique({
      where: { clientPhotoId: input.clientPhotoId },
    });
    if (existing) {
      return attachDownloadUrl(existing, baseUrl);
    }
  }

  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    select: { id: true, buildingId: true, visitorId: true, status: true },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  assertOwner(actorId, visit.visitorId);
  if (visit.status !== VisitStatus.DRAFT) {
    throw new AppError(400, 'VISIT_IMMUTABLE', 'Cannot add photos to a submitted visit');
  }

  if (!input.storageKey.startsWith(`visits/${visitId}/`)) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Storage key does not belong to this visit');
  }

  const stored = await verifyObjectExists(input.storageKey);
  if (stored.size > env.MAX_PHOTO_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'Uploaded file exceeds maximum allowed size');
  }

  const photo = await prisma.photo.create({
    data: {
      visitId,
      buildingId: visit.buildingId,
      storageKey: input.storageKey,
      category: input.category,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      accuracyMeters: input.accuracyMeters ?? null,
      capturedAt: new Date(input.capturedAt),
      uploadedById: actorId,
      fileSize: stored.size || input.fileSize,
      mimeType: input.mimeType,
      width: input.width ?? null,
      height: input.height ?? null,
      clientPhotoId: input.clientPhotoId ?? null,
    },
  });

  return attachDownloadUrl(photo, baseUrl);
}

export async function listVisitPhotos(
  visitId: string,
  baseUrl: string,
): Promise<PhotoWithUrl[]> {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    select: { id: true },
  });
  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
  }

  const photos = await prisma.photo.findMany({
    where: { visitId },
    orderBy: { capturedAt: 'desc' },
  });

  return Promise.all(photos.map((p) => attachDownloadUrl(p, baseUrl)));
}

export async function listBuildingPhotos(
  buildingId: string,
  params: { page: number; pageSize: number },
  baseUrl: string,
) {
  const building = await prisma.building.findUnique({
    where: { id: buildingId },
    select: { id: true },
  });
  if (!building) {
    throw new AppError(404, 'BUILDING_NOT_FOUND', 'Building not found');
  }

  const [rows, total] = await Promise.all([
    prisma.photo.findMany({
      where: { buildingId },
      orderBy: { capturedAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.photo.count({ where: { buildingId } }),
  ]);

  const items = await Promise.all(rows.map((p) => attachDownloadUrl(p, baseUrl)));

  return {
    items,
    page: params.page,
    pageSize: params.pageSize,
    total,
  };
}

export async function deletePhoto(actorId: string, photoId: string): Promise<void> {
  const photo = await prisma.photo.findUnique({
    where: { id: photoId },
    include: { visit: { select: { id: true, visitorId: true, status: true } } },
  });

  if (!photo) {
    throw new AppError(404, 'PHOTO_NOT_FOUND', 'Photo not found');
  }

  assertOwner(actorId, photo.visit.visitorId);
  if (photo.visit.status !== VisitStatus.DRAFT) {
    throw new AppError(400, 'VISIT_IMMUTABLE', 'Cannot delete photos from a submitted visit');
  }

  await prisma.photo.delete({ where: { id: photoId } });
  await deleteStoredObject(photo.storageKey);
}
