import fs from 'fs/promises';
import path from 'path';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5433/solar_inventory?schema=public';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-characters-long';
process.env.STORAGE_DRIVER = 'local';

import { EquipmentType, PhotoCategory, Role } from '@prisma/client';
import { app } from '../src/app';
import { env } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import { signAccessToken } from '../src/utils/jwt';
import { hashPassword } from '../src/utils/password';

const TEST_DOMAIN = '@photos-test.solar.local';
const SITE_CODE = 'TST_PHOTO_SITE';

describe('Photos & Storage API', () => {
  let visitor1Token: string;
  let visitor2Token: string;
  let viewerToken: string;
  let buildingId: string;
  let visitId: string;
  let photoId: string;

  beforeAll(async () => {
    await prisma.site.deleteMany({ where: { siteCode: SITE_CODE } });
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });

    const passwordHash = await hashPassword('Password123!');
    const [admin, visitor1, visitor2, viewer] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Photo Admin',
          email: `admin${TEST_DOMAIN}`,
          passwordHash,
          role: Role.ADMIN,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Photo Visitor 1',
          email: `visitor1${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VISITOR,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Photo Visitor 2',
          email: `visitor2${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VISITOR,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Photo Viewer',
          email: `viewer${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VIEWER,
        },
      }),
    ]);

    visitor1Token = signAccessToken({ sub: visitor1.id, role: Role.VISITOR });
    visitor2Token = signAccessToken({ sub: visitor2.id, role: Role.VISITOR });
    viewerToken = signAccessToken({ sub: viewer.id, role: Role.VIEWER });

    const site = await prisma.site.create({
      data: {
        siteCode: SITE_CODE,
        institutionName: 'Photo Test Site',
        city: 'Lucknow',
        state: 'UP',
        createdById: admin.id,
        buildings: {
          create: {
            buildingCode: 'PH01',
            buildingName: 'Photo Building 1',
          },
        },
      },
      include: { buildings: true },
    });
    buildingId = site.buildings[0]!.id;

    await prisma.planVersion.create({
      data: {
        buildingId,
        version: 1,
        isCurrent: true,
        changeNote: 'Initial plan',
        createdById: admin.id,
        items: {
          create: [
            {
              equipmentType: EquipmentType.MODULE,
              quantity: 10,
              capacityUnit: 'Wp',
              sortOrder: 0,
            },
          ],
        },
      },
    });

    const visitRes = await request(app)
      .post('/api/v1/visits')
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({ buildingId });
    visitId = visitRes.body.data.id;
    const obsId = visitRes.body.data.observations[0].id as string;
    await request(app)
      .patch(`/api/v1/equipment/${obsId}`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({ actualQuantity: 10 });
  });

  afterAll(async () => {
    if (visitId) {
      await fs.rm(path.resolve(env.LOCAL_UPLOAD_DIR, 'visits', visitId), {
        recursive: true,
        force: true,
      });
    }
    await prisma.site.deleteMany({ where: { siteCode: SITE_CODE } });
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
    await prisma.$disconnect();
  });

  it('rejects invalid mimeType and oversized files', async () => {
    const [badMime, tooBig] = await Promise.all([
      request(app)
        .post(`/api/v1/visits/${visitId}/photos/upload-url`)
        .set('Authorization', `Bearer ${visitor1Token}`)
        .send({
          mimeType: 'application/pdf',
          fileSize: 1024,
          category: PhotoCategory.SOLAR_MODULES,
        }),
      request(app)
        .post(`/api/v1/visits/${visitId}/photos/upload-url`)
        .set('Authorization', `Bearer ${visitor1Token}`)
        .send({
          mimeType: 'image/jpeg',
          fileSize: 20 * 1024 * 1024,
          category: PhotoCategory.SOLAR_MODULES,
        }),
    ]);

    expect(badMime.status).toBe(400);
    expect(tooBig.status).toBe(400);
  });

  it('generates signed upload URL, uploads binary, confirms idempotently, and serves signed download', async () => {
    const urlRes = await request(app)
      .post(`/api/v1/visits/${visitId}/photos/upload-url`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({
        mimeType: 'image/jpeg',
        fileSize: 16,
        category: PhotoCategory.SOLAR_MODULES,
      });

    expect(urlRes.status).toBe(200);
    const { storageKey, uploadUrl } = urlRes.body.data as {
      storageKey: string;
      uploadUrl: string;
    };
    const uploadPath = new URL(uploadUrl).pathname + new URL(uploadUrl).search;

    // Confirming before upload must fail
    const prematureConfirm = await request(app)
      .post(`/api/v1/visits/${visitId}/photos/confirm`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({
        storageKey,
        category: PhotoCategory.SOLAR_MODULES,
        capturedAt: new Date().toISOString(),
        fileSize: 16,
        mimeType: 'image/jpeg',
      });
    expect(prematureConfirm.status).toBe(400);
    expect(prematureConfirm.body.error.code).toBe('UPLOAD_NOT_FOUND');

    // Upload binary to signed URL
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0xff, 0xd9]);
    const putRes = await request(app)
      .put(uploadPath)
      .set('Content-Type', 'image/jpeg')
      .send(fakeJpeg);
    expect(putRes.status).toBe(200);

    // Confirm with clientPhotoId
    const confirmRes = await request(app)
      .post(`/api/v1/visits/${visitId}/photos/confirm`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({
        storageKey,
        category: PhotoCategory.SOLAR_MODULES,
        latitude: 26.8693,
        longitude: 80.9163,
        accuracyMeters: 8.5,
        capturedAt: new Date().toISOString(),
        fileSize: fakeJpeg.length,
        mimeType: 'image/jpeg',
        width: 1600,
        height: 1200,
        clientPhotoId: 'client-photo-001',
      });

    expect(confirmRes.status).toBe(201);
    expect(confirmRes.body.data.downloadUrl).toContain('/storage/download');
    photoId = confirmRes.body.data.id;

    // Idempotent retry
    const retryRes = await request(app)
      .post(`/api/v1/visits/${visitId}/photos/confirm`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({
        storageKey,
        category: PhotoCategory.SOLAR_MODULES,
        capturedAt: new Date().toISOString(),
        fileSize: fakeJpeg.length,
        mimeType: 'image/jpeg',
        clientPhotoId: 'client-photo-001',
      });
    expect(retryRes.status).toBe(201);
    expect(retryRes.body.data.id).toBe(photoId);

    // Download via signed URL
    const dlPath =
      new URL(confirmRes.body.data.downloadUrl).pathname +
      new URL(confirmRes.body.data.downloadUrl).search;
    const dlRes = await request(app).get(dlPath);
    expect(dlRes.status).toBe(200);
  });

  it('enforces ownership and immutability on photos', async () => {
    const [otherUpload, viewerList, buildingList] = await Promise.all([
      request(app)
        .post(`/api/v1/visits/${visitId}/photos/upload-url`)
        .set('Authorization', `Bearer ${visitor2Token}`)
        .send({
          mimeType: 'image/jpeg',
          fileSize: 100,
          category: PhotoCategory.INVERTER,
        }),
      request(app)
        .get(`/api/v1/visits/${visitId}/photos`)
        .set('Authorization', `Bearer ${viewerToken}`),
      request(app)
        .get(`/api/v1/buildings/${buildingId}/photos`)
        .set('Authorization', `Bearer ${viewerToken}`),
    ]);

    expect(otherUpload.status).toBe(403);
    expect(viewerList.status).toBe(200);
    expect(viewerList.body.data).toHaveLength(1);
    expect(buildingList.status).toBe(200);
    expect(buildingList.body.data.items).toHaveLength(1);

    // Submit visit -> photos become immutable
    const submitRes = await request(app)
      .post(`/api/v1/visits/${visitId}/submit`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({});
    expect(submitRes.status).toBe(200);

    const [postAfterSubmit, delAfterSubmit] = await Promise.all([
      request(app)
        .post(`/api/v1/visits/${visitId}/photos/upload-url`)
        .set('Authorization', `Bearer ${visitor1Token}`)
        .send({
          mimeType: 'image/jpeg',
          fileSize: 100,
          category: PhotoCategory.ACDB,
        }),
      request(app)
        .delete(`/api/v1/photos/${photoId}`)
        .set('Authorization', `Bearer ${visitor1Token}`),
    ]);

    expect(postAfterSubmit.status).toBe(400);
    expect(postAfterSubmit.body.error.code).toBe('VISIT_IMMUTABLE');
    expect(delAfterSubmit.status).toBe(400);
    expect(delAfterSubmit.body.error.code).toBe('VISIT_IMMUTABLE');
  });
});
