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
import { saveLocalObject } from '../src/services/storage.service';
import { signAccessToken } from '../src/utils/jwt';
import { hashPassword } from '../src/utils/password';

const TEST_DOMAIN = '@reports-test.solar.local';
const SITE_CODE = 'TST_RPT_SITE';

describe('Dashboard & Reports API', () => {
  let viewerToken: string;
  let viewerId: string;
  let siteId: string;
  let buildingId: string;
  let visitId: string;

  beforeAll(async () => {
    await prisma.site.deleteMany({ where: { siteCode: SITE_CODE } });
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });

    const passwordHash = await hashPassword('Password123!');
    const [admin, visitor, viewer] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Report Admin',
          email: `admin${TEST_DOMAIN}`,
          passwordHash,
          role: Role.ADMIN,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Report Visitor',
          email: `visitor${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VISITOR,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Report Viewer',
          email: `viewer${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VIEWER,
        },
      }),
    ]);

    viewerId = viewer.id;
    const visitorToken = signAccessToken({ sub: visitor.id, role: Role.VISITOR });
    viewerToken = signAccessToken({ sub: viewer.id, role: Role.VIEWER });

    const site = await prisma.site.create({
      data: {
        siteCode: SITE_CODE,
        institutionName: 'Report Test Site',
        city: 'Lucknow',
        state: 'UP',
        createdById: admin.id,
        buildings: {
          create: {
            buildingCode: 'RB01',
            buildingName: 'Report Building 1',
          },
        },
      },
      include: { buildings: true },
    });
    siteId = site.id;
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
              make: 'Waaree',
              capacity: 580,
              capacityUnit: 'Wp',
              quantity: 50,
              sortOrder: 0,
            },
          ],
        },
      },
    });

    const visitRes = await request(app)
      .post('/api/v1/visits')
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({ buildingId });
    visitId = visitRes.body.data.id;
    const obsId = visitRes.body.data.observations[0].id as string;

    await request(app)
      .patch(`/api/v1/equipment/${obsId}`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({ actualQuantity: 25 });

    const storageKey = `visits/${visitId}/report-test-photo.jpg`;
    await saveLocalObject(storageKey, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
    await prisma.photo.create({
      data: {
        visitId,
        buildingId,
        storageKey,
        category: PhotoCategory.SOLAR_MODULES,
        capturedAt: new Date(),
        uploadedById: visitor.id,
        fileSize: 7,
        mimeType: 'image/jpeg',
      },
    });

    await request(app)
      .post(`/api/v1/visits/${visitId}/submit`)
      .set('Authorization', `Bearer ${visitorToken}`)
      .send({});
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

  it('serves dashboard summary, sites, recent visits, and progress', async () => {
    const [sumRes, sitesRes, recentRes, progRes] = await Promise.all([
      request(app).get('/api/v1/dashboard/summary').set('Authorization', `Bearer ${viewerToken}`),
      request(app).get('/api/v1/dashboard/sites').set('Authorization', `Bearer ${viewerToken}`),
      request(app)
        .get('/api/v1/dashboard/recent-visits')
        .set('Authorization', `Bearer ${viewerToken}`),
      request(app).get('/api/v1/dashboard/progress').set('Authorization', `Bearer ${viewerToken}`),
    ]);

    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.siteCount).toBeGreaterThanOrEqual(1);
    expect(sitesRes.status).toBe(200);
    expect(recentRes.status).toBe(200);
    expect(progRes.status).toBe(200);
    expect(progRes.body.data.MODULE).toBeDefined();
  });

  it('serves JSON reports and Excel/ZIP exports and logs REPORT_EXPORTED', async () => {
    const [siteJson, bldJson, visitJson] = await Promise.all([
      request(app)
        .get(`/api/v1/reports/sites/${siteId}`)
        .set('Authorization', `Bearer ${viewerToken}`),
      request(app)
        .get(`/api/v1/reports/buildings/${buildingId}`)
        .set('Authorization', `Bearer ${viewerToken}`),
      request(app)
        .get(`/api/v1/reports/visits/${visitId}`)
        .set('Authorization', `Bearer ${viewerToken}`),
    ]);

    expect(siteJson.status).toBe(200);
    expect(bldJson.status).toBe(200);
    expect(visitJson.status).toBe(200);
    expect(visitJson.body.data.comparison.overallCompletionPercentage).toBe(50);

    const binaryParser = (
      res: request.Response,
      cb: (err: Error | null, body: Buffer) => void,
    ) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
      res.on('error', (err: Error) => cb(err, Buffer.alloc(0)));
    };

    const [visitXlsx, bldXlsx, siteXlsx, photosZip] = await Promise.all([
      request(app)
        .get(`/api/v1/reports/visits/${visitId}/excel`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .buffer(true)
        .parse(binaryParser),
      request(app)
        .get(`/api/v1/reports/buildings/${buildingId}/excel`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .buffer(true)
        .parse(binaryParser),
      request(app)
        .get(`/api/v1/reports/sites/${siteId}/excel`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .buffer(true)
        .parse(binaryParser),
      request(app)
        .get(`/api/v1/reports/buildings/${buildingId}/photos`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .buffer(true)
        .parse(binaryParser),
    ]);

    expect(visitXlsx.status).toBe(200);
    expect((visitXlsx.body as Buffer).subarray(0, 2).toString('utf8')).toBe('PK');
    expect(bldXlsx.status).toBe(200);
    expect((bldXlsx.body as Buffer).subarray(0, 2).toString('utf8')).toBe('PK');
    expect(siteXlsx.status).toBe(200);
    expect((siteXlsx.body as Buffer).subarray(0, 2).toString('utf8')).toBe('PK');
    expect(photosZip.status).toBe(200);
    expect((photosZip.body as Buffer).subarray(0, 2).toString('utf8')).toBe('PK');

    const auditCount = await prisma.auditLog.count({
      where: { userId: viewerId, action: 'REPORT_EXPORTED' },
    });
    expect(auditCount).toBe(4);
  });
});
