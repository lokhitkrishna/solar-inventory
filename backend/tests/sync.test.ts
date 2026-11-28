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

import { BuildingStatus, EquipmentType, PhotoCategory, Role, VisitStatus } from '@prisma/client';
import { app } from '../src/app';
import { env } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import { signAccessToken } from '../src/utils/jwt';
import { hashPassword } from '../src/utils/password';

const TEST_DOMAIN = '@sync-test.solar.local';
const SITE_CODE = 'TST_SYNC_SITE';

describe('Offline Sync API', () => {
  let visitorToken: string;
  let buildingId: string;
  let oldPlanVersionId: string;
  let currentPlanVersionId: string;
  let planItemId: string;
  let syncedVisitId: string;

  beforeAll(async () => {
    await prisma.site.deleteMany({ where: { siteCode: SITE_CODE } });
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });

    const passwordHash = await hashPassword('Password123!');
    const [admin, visitor] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Sync Admin',
          email: `admin${TEST_DOMAIN}`,
          passwordHash,
          role: Role.ADMIN,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Sync Visitor',
          email: `visitor${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VISITOR,
        },
      }),
    ]);

    visitorToken = signAccessToken({ sub: visitor.id, role: Role.VISITOR });

    const site = await prisma.site.create({
      data: {
        siteCode: SITE_CODE,
        institutionName: 'Sync Test Site',
        city: 'Lucknow',
        state: 'UP',
        createdById: admin.id,
        buildings: {
          create: {
            buildingCode: 'SB01',
            buildingName: 'Sync Building 1',
          },
        },
      },
      include: { buildings: true },
    });
    buildingId = site.buildings[0]!.id;

    const v1 = await prisma.planVersion.create({
      data: {
        buildingId,
        version: 1,
        isCurrent: false,
        changeNote: 'Old plan',
        createdById: admin.id,
        items: {
          create: [{ equipmentType: EquipmentType.MODULE, quantity: 10, sortOrder: 0 }],
        },
      },
    });
    oldPlanVersionId = v1.id;

    const v2 = await prisma.planVersion.create({
      data: {
        buildingId,
        version: 2,
        isCurrent: true,
        changeNote: 'Current plan',
        createdById: admin.id,
        items: {
          create: [{ equipmentType: EquipmentType.MODULE, quantity: 20, sortOrder: 0 }],
        },
      },
      include: { items: true },
    });
    currentPlanVersionId = v2.id;
    planItemId = v2.items[0]!.id;
  });

  afterAll(async () => {
    if (syncedVisitId) {
      await fs.rm(path.resolve(env.LOCAL_UPLOAD_DIR, 'visits', syncedVisitId), {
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

  it('syncs a batch with partial failure (PLAN_VERSION_CONFLICT) and is idempotent on retry', async () => {
    const syncRes = await request(app)
      .post('/api/v1/sync/visits')
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({
        visits: [
          {
            clientVisitId: 'sync-visit-ok-1',
            buildingId,
            planVersionId: currentPlanVersionId,
            visitDate: new Date().toISOString(),
            status: VisitStatus.DRAFT,
            progressStatus: BuildingStatus.IN_PROGRESS,
            observations: [
              {
                planItemId,
                equipmentType: EquipmentType.MODULE,
                plannedQuantity: 20,
                actualQuantity: 10,
              },
            ],
          },
          {
            clientVisitId: 'sync-visit-conflict-1',
            buildingId,
            planVersionId: oldPlanVersionId,
            visitDate: new Date().toISOString(),
            status: VisitStatus.DRAFT,
            progressStatus: BuildingStatus.IN_PROGRESS,
            observations: [
              {
                equipmentType: EquipmentType.MODULE,
                plannedQuantity: 10,
                actualQuantity: 5,
              },
            ],
          },
        ],
      });

    expect(syncRes.status).toBe(200);
    const results = syncRes.body.data.results as Array<{
      clientVisitId: string;
      status: string;
      visitId?: string;
      code?: string;
    }>;
    expect(results).toHaveLength(2);
    expect(results[0]!.status).toBe('SYNCED');
    expect(results[1]!.status).toBe('FAILED');
    expect(results[1]!.code).toBe('PLAN_VERSION_CONFLICT');
    syncedVisitId = results[0]!.visitId!;

    // Idempotent retry
    const retryRes = await request(app)
      .post('/api/v1/sync/visits')
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({
        visits: [
          {
            clientVisitId: 'sync-visit-ok-1',
            buildingId,
            planVersionId: currentPlanVersionId,
            visitDate: new Date().toISOString(),
            status: VisitStatus.DRAFT,
            progressStatus: BuildingStatus.IN_PROGRESS,
            observations: [
              {
                planItemId,
                equipmentType: EquipmentType.MODULE,
                plannedQuantity: 20,
                actualQuantity: 10,
              },
            ],
          },
        ],
      });

    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.results[0].visitId).toBe(syncedVisitId);
  });

  it('syncs photos in two steps and reports sync status', async () => {
    const step1 = await request(app)
      .post('/api/v1/sync/photos')
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({
        photos: [
          {
            clientPhotoId: 'sync-photo-1',
            clientVisitId: 'sync-visit-ok-1',
            mimeType: 'image/jpeg',
            fileSize: 8,
            category: PhotoCategory.SOLAR_MODULES,
            capturedAt: new Date().toISOString(),
          },
        ],
      });

    expect(step1.status).toBe(200);
    const outcome1 = step1.body.data.results[0];
    expect(outcome1.status).toBe('UPLOAD_REQUIRED');

    const uploadPath = new URL(outcome1.uploadUrl).pathname + new URL(outcome1.uploadUrl).search;
    await request(app)
      .put(uploadPath)
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 0xff, 0xd9]));

    const step2 = await request(app)
      .post('/api/v1/sync/photos')
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({
        photos: [
          {
            clientPhotoId: 'sync-photo-1',
            clientVisitId: 'sync-visit-ok-1',
            mimeType: 'image/jpeg',
            fileSize: 8,
            category: PhotoCategory.SOLAR_MODULES,
            capturedAt: new Date().toISOString(),
            storageKey: outcome1.storageKey,
          },
        ],
      });

    expect(step2.status).toBe(200);
    expect(step2.body.data.results[0].status).toBe('SYNCED');

    const statusRes = await request(app)
      .get('/api/v1/sync/status')
      .set('Authorization', `Bearer ${visitorToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.syncedVisitCount).toBeGreaterThanOrEqual(1);
    expect(statusRes.body.data.syncedPhotoCount).toBeGreaterThanOrEqual(1);
  });
});
