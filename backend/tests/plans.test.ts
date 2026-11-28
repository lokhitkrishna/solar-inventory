import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5433/solar_inventory?schema=public';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-characters-long';

import { EquipmentType, Role } from '@prisma/client';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { signAccessToken } from '../src/utils/jwt';
import { hashPassword } from '../src/utils/password';

const TEST_DOMAIN = '@plans-test.solar.local';
const SITE_CODE = 'TST_PLAN_SITE';

describe('Planned Installation API', () => {
  let adminToken: string;
  let visitorToken: string;
  let viewerToken: string;
  let buildingId: string;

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
          name: 'Plans Admin',
          email: `admin${TEST_DOMAIN}`,
          passwordHash,
          role: Role.ADMIN,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Plans Visitor',
          email: `visitor${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VISITOR,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Plans Viewer',
          email: `viewer${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VIEWER,
        },
      }),
    ]);

    adminToken = signAccessToken({ sub: admin.id, role: Role.ADMIN });
    visitorToken = signAccessToken({ sub: visitor.id, role: Role.VISITOR });
    viewerToken = signAccessToken({ sub: viewer.id, role: Role.VIEWER });

    const site = await prisma.site.create({
      data: {
        siteCode: SITE_CODE,
        institutionName: 'Plan Test Site',
        city: 'Lucknow',
        state: 'UP',
        createdById: admin.id,
        buildings: {
          create: {
            buildingCode: 'PB01',
            buildingName: 'Plan Building 1',
          },
        },
      },
      include: { buildings: true },
    });
    buildingId = site.buildings[0]!.id;
  });

  afterAll(async () => {
    await prisma.site.deleteMany({ where: { siteCode: SITE_CODE } });
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
    await prisma.$disconnect();
  });

  it('creates v1, revises to v2, preserves history, and updates building overview', async () => {
    const createRes = await request(app)
      .post(`/api/v1/buildings/${buildingId}/planned-installation`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          {
            equipmentType: EquipmentType.MODULE,
            make: 'Waaree',
            capacity: 580,
            quantity: 250,
          },
          {
            equipmentType: EquipmentType.INVERTER,
            make: 'Sungrow',
            capacity: 50,
            quantity: 6,
          },
        ],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.version).toBe(1);
    expect(createRes.body.data.isCurrent).toBe(true);
    expect(createRes.body.data.grouped.MODULE[0].capacityUnit).toBe('Wp');
    expect(createRes.body.data.grouped.INVERTER[0].capacityUnit).toBe('kW');

    // Second POST must return 409
    const dupPost = await request(app)
      .post(`/api/v1/buildings/${buildingId}/planned-installation`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ equipmentType: EquipmentType.ACDB, quantity: 2 }],
      });
    expect(dupPost.status).toBe(409);

    // Revise to v2
    const reviseRes = await request(app)
      .patch(`/api/v1/buildings/${buildingId}/planned-installation`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        changeNote: 'Added 2 ACDB units and increased modules to 260',
        items: [
          {
            equipmentType: EquipmentType.MODULE,
            make: 'Waaree',
            capacity: 580,
            quantity: 260,
          },
          {
            equipmentType: EquipmentType.INVERTER,
            make: 'Sungrow',
            capacity: 50,
            quantity: 6,
          },
          {
            equipmentType: EquipmentType.ACDB,
            make: 'L&T',
            quantity: 2,
          },
        ],
      });

    expect(reviseRes.status).toBe(200);
    expect(reviseRes.body.data.version).toBe(2);
    expect(reviseRes.body.data.isCurrent).toBe(true);
    expect(reviseRes.body.data.diffSummary).toMatchObject({
      added: 1,
      removed: 0,
      changed: 1,
      previousVersion: 1,
      newVersion: 2,
    });

    const historyRes = await request(app)
      .get(`/api/v1/buildings/${buildingId}/planned-installation/history`)
      .set('Authorization', `Bearer ${visitorToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data).toHaveLength(2);
    expect(historyRes.body.data[0].version).toBe(2);
    expect(historyRes.body.data[0].isCurrent).toBe(true);
    expect(historyRes.body.data[1].version).toBe(1);
    expect(historyRes.body.data[1].isCurrent).toBe(false);

    const v1Res = await request(app)
      .get(`/api/v1/buildings/${buildingId}/planned-installation/versions/1`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(v1Res.status).toBe(200);
    expect(v1Res.body.data.version).toBe(1);

    const overviewRes = await request(app)
      .get(`/api/v1/buildings/${buildingId}/overview`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.plan.version).toBe(2);
    expect(overviewRes.body.data.plan.totalsByType.MODULE.totalQuantity).toBe(260);
  });

  it('prevents two concurrent revisions from both becoming current', async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .patch(`/api/v1/buildings/${buildingId}/planned-installation`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          changeNote: 'Concurrent revision A',
          items: [{ equipmentType: EquipmentType.MODULE, quantity: 270 }],
        }),
      request(app)
        .patch(`/api/v1/buildings/${buildingId}/planned-installation`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          changeNote: 'Concurrent revision B',
          items: [{ equipmentType: EquipmentType.MODULE, quantity: 280 }],
        }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const currentRows = await prisma.planVersion.findMany({
      where: { buildingId, isCurrent: true },
    });
    expect(currentRows).toHaveLength(1);
  });

  it('forbids VISITOR and VIEWER on writes (403) while allowing reads (200)', async () => {
    const [vPatch, vwPatch, vRead, vwRead] = await Promise.all([
      request(app)
        .patch(`/api/v1/buildings/${buildingId}/planned-installation`)
        .set('Authorization', `Bearer ${visitorToken}`)
        .send({
          changeNote: 'Unauthorized',
          items: [{ equipmentType: EquipmentType.MODULE, quantity: 10 }],
        }),
      request(app)
        .post(`/api/v1/buildings/${buildingId}/planned-installation`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({
          items: [{ equipmentType: EquipmentType.MODULE, quantity: 10 }],
        }),
      request(app)
        .get(`/api/v1/buildings/${buildingId}/planned-installation`)
        .set('Authorization', `Bearer ${visitorToken}`),
      request(app)
        .get(`/api/v1/buildings/${buildingId}/planned-installation`)
        .set('Authorization', `Bearer ${viewerToken}`),
    ]);

    expect(vPatch.status).toBe(403);
    expect(vwPatch.status).toBe(403);
    expect(vRead.status).toBe(200);
    expect(vwRead.status).toBe(200);
  });

  it('rejects negative quantity and revision without changeNote with 400', async () => {
    const [negQty, noNote] = await Promise.all([
      request(app)
        .patch(`/api/v1/buildings/${buildingId}/planned-installation`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          changeNote: 'Invalid negative qty',
          items: [{ equipmentType: EquipmentType.MODULE, quantity: -5 }],
        }),
      request(app)
        .patch(`/api/v1/buildings/${buildingId}/planned-installation`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          changeNote: '',
          items: [{ equipmentType: EquipmentType.MODULE, quantity: 10 }],
        }),
    ]);

    expect(negQty.status).toBe(400);
    expect(noNote.status).toBe(400);
  });
});
