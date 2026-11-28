import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5433/solar_inventory?schema=public';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-characters-long';

import { BuildingStatus, EquipmentType, Role } from '@prisma/client';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { signAccessToken } from '../src/utils/jwt';
import { hashPassword } from '../src/utils/password';

const TEST_DOMAIN = '@visits-test.solar.local';
const SITE_CODE = 'TST_VISIT_SITE';

describe('Visits & Equipment Observations API', () => {
  let adminToken: string;
  let visitor1Token: string;
  let visitor2Token: string;
  let viewerToken: string;
  let buildingId: string;
  let visitId: string;
  let plannedObsId: string;
  let extraObsId: string;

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
          name: 'Visit Admin',
          email: `admin${TEST_DOMAIN}`,
          passwordHash,
          role: Role.ADMIN,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Visitor One',
          email: `visitor1${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VISITOR,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Visitor Two',
          email: `visitor2${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VISITOR,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Visit Viewer',
          email: `viewer${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VIEWER,
        },
      }),
    ]);

    adminToken = signAccessToken({ sub: admin.id, role: Role.ADMIN });
    visitor1Token = signAccessToken({ sub: visitor1.id, role: Role.VISITOR });
    visitor2Token = signAccessToken({ sub: visitor2.id, role: Role.VISITOR });
    viewerToken = signAccessToken({ sub: viewer.id, role: Role.VIEWER });

    const site = await prisma.site.create({
      data: {
        siteCode: SITE_CODE,
        institutionName: 'Visit Test Site',
        city: 'Lucknow',
        state: 'UP',
        createdById: admin.id,
        buildings: {
          create: {
            buildingCode: 'VB01',
            buildingName: 'Visit Building 1',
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
              make: 'Waaree',
              capacity: 580,
              capacityUnit: 'Wp',
              quantity: 100,
              sortOrder: 0,
            },
          ],
        },
      },
    });
  });

  afterAll(async () => {
    await prisma.site.deleteMany({ where: { siteCode: SITE_CODE } });
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
    await prisma.$disconnect();
  });

  it('creates a DRAFT visit idempotently by clientVisitId and forbids VIEWER', async () => {
    const viewerRes = await request(app)
      .post('/api/v1/visits')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ buildingId });
    expect(viewerRes.status).toBe(403);

    const clientVisitId = 'client-visit-uuid-001';
    const createRes = await request(app)
      .post('/api/v1/visits')
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({ buildingId, clientVisitId });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.visitNumber).toBe(1);
    expect(createRes.body.data.status).toBe('DRAFT');
    expect(createRes.body.data.observations).toHaveLength(1);
    expect(createRes.body.data.observations[0].plannedQuantity).toBe(100);
    expect(createRes.body.data.observations[0].actualQuantity).toBeNull();

    visitId = createRes.body.data.id;
    plannedObsId = createRes.body.data.observations[0].id;

    // Retry with same clientVisitId must not create visitNumber 2
    const retryRes = await request(app)
      .post('/api/v1/visits')
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({ buildingId, clientVisitId });
    expect(retryRes.status).toBe(201);
    expect(retryRes.body.data.id).toBe(visitId);
    expect(retryRes.body.data.visitNumber).toBe(1);
  });

  it('enforces ownership: another VISITOR and ADMIN cannot edit someone else’s DRAFT visit', async () => {
    const [otherVisitorRes, adminRes] = await Promise.all([
      request(app)
        .patch(`/api/v1/visits/${visitId}`)
        .set('Authorization', `Bearer ${visitor2Token}`)
        .send({ remarks: 'Hijack' }),
      request(app)
        .patch(`/api/v1/equipment/${plannedObsId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ actualQuantity: 50 }),
    ]);

    expect(otherVisitorRes.status).toBe(403);
    expect(adminRes.status).toBe(403);
  });

  it('rejects submit when actualQuantity is missing, then calculates comparison on server', async () => {
    const incompleteSubmit = await request(app)
      .post(`/api/v1/visits/${visitId}/submit`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({});
    expect(incompleteSubmit.status).toBe(400);
    expect(incompleteSubmit.body.error.code).toBe('INCOMPLETE_OBSERVATIONS');

    const updateObsRes = await request(app)
      .patch(`/api/v1/equipment/${plannedObsId}`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({ actualQuantity: 45, remarks: '45 modules mounted' });
    expect(updateObsRes.status).toBe(200);

    const extraRes = await request(app)
      .post(`/api/v1/visits/${visitId}/equipment`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({
        equipmentType: EquipmentType.OTHER,
        make: 'Lightning Arrester',
        actualQuantity: 2,
      });
    expect(extraRes.status).toBe(201);
    extraObsId = extraRes.body.data.id;

    const compRes = await request(app)
      .get(`/api/v1/visits/${visitId}/comparison`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(compRes.status).toBe(200);
    expect(compRes.body.data.totalPlanned).toBe(100);
    expect(compRes.body.data.totalRemaining).toBe(55);
    expect(compRes.body.data.overallCompletionPercentage).toBe(45);
  });

  it('submits visit, locks it as immutable, and preserves history on Visit #2', async () => {
    const submitRes = await request(app)
      .post(`/api/v1/visits/${visitId}/submit`)
      .set('Authorization', `Bearer ${visitor1Token}`)
      .send({ progressStatus: BuildingStatus.IN_PROGRESS, remarks: 'Round 1 complete' });

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe('SUBMITTED');
    expect(submitRes.body.data.submittedAt).toBeTruthy();

    // Immutability checks
    const [editVisit, editObs, addExtra, delExtra] = await Promise.all([
      request(app)
        .patch(`/api/v1/visits/${visitId}`)
        .set('Authorization', `Bearer ${visitor1Token}`)
        .send({ remarks: 'Tamper' }),
      request(app)
        .patch(`/api/v1/equipment/${plannedObsId}`)
        .set('Authorization', `Bearer ${visitor1Token}`)
        .send({ actualQuantity: 99 }),
      request(app)
        .post(`/api/v1/visits/${visitId}/equipment`)
        .set('Authorization', `Bearer ${visitor1Token}`)
        .send({ equipmentType: EquipmentType.OTHER, actualQuantity: 1 }),
      request(app)
        .delete(`/api/v1/equipment/${extraObsId}`)
        .set('Authorization', `Bearer ${visitor1Token}`),
    ]);

    expect(editVisit.status).toBe(400);
    expect(editVisit.body.error.code).toBe('VISIT_IMMUTABLE');
    expect(editObs.status).toBe(400);
    expect(addExtra.status).toBe(400);
    expect(delExtra.status).toBe(400);

    // Create Visit #2 and verify history preserves Visit #1
    const visit2Res = await request(app)
      .post('/api/v1/visits')
      .set('Authorization', `Bearer ${visitor2Token}`)
      .send({ buildingId });
    expect(visit2Res.status).toBe(201);
    expect(visit2Res.body.data.visitNumber).toBe(2);

    const historyRes = await request(app)
      .get(`/api/v1/buildings/${buildingId}/visits`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.items).toHaveLength(2);
  });
});
