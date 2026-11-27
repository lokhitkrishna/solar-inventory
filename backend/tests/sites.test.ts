import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5433/solar_inventory?schema=public';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-characters-long';

import { Role } from '@prisma/client';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { signAccessToken } from '../src/utils/jwt';
import { hashPassword } from '../src/utils/password';

const TEST_DOMAIN = '@sites-test.solar.local';
const SITE_PREFIX = 'TST_';

describe('Sites & Buildings API', () => {
  let adminToken: string;
  let visitorToken: string;
  let viewerToken: string;
  let siteId: string;
  let buildingId: string;

  beforeAll(async () => {
    await prisma.site.deleteMany({
      where: { siteCode: { startsWith: SITE_PREFIX } },
    });
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: TEST_DOMAIN } },
    });

    const passwordHash = await hashPassword('Password123!');
    const [admin, visitor, viewer] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Sites Admin',
          email: `admin${TEST_DOMAIN}`,
          passwordHash,
          role: Role.ADMIN,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Sites Visitor',
          email: `visitor${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VISITOR,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Sites Viewer',
          email: `viewer${TEST_DOMAIN}`,
          passwordHash,
          role: Role.VIEWER,
        },
      }),
    ]);

    adminToken = signAccessToken({ sub: admin.id, role: Role.ADMIN });
    visitorToken = signAccessToken({ sub: visitor.id, role: Role.VISITOR });
    viewerToken = signAccessToken({ sub: viewer.id, role: Role.VIEWER });
  });

  afterAll(async () => {
    await prisma.site.deleteMany({
      where: { siteCode: { startsWith: SITE_PREFIX } },
    });
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: TEST_DOMAIN } },
    });
    await prisma.$disconnect();
  });

  it('allows ADMIN to create and update sites and rejects duplicate siteCode with 409', async () => {
    const createRes = await request(app)
      .post('/api/v1/sites')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        siteCode: `${SITE_PREFIX}ALPHA`,
        institutionName: 'Alpha Solar Institute',
        city: 'Lucknow',
        state: 'Uttar Pradesh',
        latitude: 26.85,
        longitude: 80.95,
      });

    expect(createRes.status).toBe(201);
    siteId = createRes.body.data.id;

    const dupRes = await request(app)
      .post('/api/v1/sites')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        siteCode: `${SITE_PREFIX}ALPHA`,
        institutionName: 'Duplicate',
        city: 'Lucknow',
        state: 'Uttar Pradesh',
      });
    expect(dupRes.status).toBe(409);

    const updateRes = await request(app)
      .patch(`/api/v1/sites/${siteId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ institutionName: 'Alpha Solar Institute Updated' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.institutionName).toBe('Alpha Solar Institute Updated');
  });

  it('allows ADMIN to create/update buildings and rejects duplicate buildingCode with 409', async () => {
    const createRes = await request(app)
      .post(`/api/v1/sites/${siteId}/buildings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingCode: 'B01',
        buildingName: 'Main Academic Block',
        description: 'North wing roof',
      });

    expect(createRes.status).toBe(201);
    buildingId = createRes.body.data.id;

    const dupRes = await request(app)
      .post(`/api/v1/sites/${siteId}/buildings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingCode: 'B01',
        buildingName: 'Duplicate Block',
      });
    expect(dupRes.status).toBe(409);

    const patchRes = await request(app)
      .patch(`/api/v1/buildings/${buildingId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ buildingName: 'Main Academic Block A' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.buildingName).toBe('Main Academic Block A');
  });

  it('forbids VISITOR and VIEWER from writes (403) while allowing reads (200)', async () => {
    const [vWrite, vwWrite, vRead, vwRead, overviewRes] = await Promise.all([
      request(app)
        .post('/api/v1/sites')
        .set('Authorization', `Bearer ${visitorToken}`)
        .send({
          siteCode: `${SITE_PREFIX}BETA`,
          institutionName: 'Beta',
          city: 'Kanpur',
          state: 'Uttar Pradesh',
        }),
      request(app)
        .post(`/api/v1/sites/${siteId}/buildings`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ buildingCode: 'B02', buildingName: 'Lab' }),
      request(app).get('/api/v1/sites').set('Authorization', `Bearer ${visitorToken}`),
      request(app)
        .get(`/api/v1/sites/${siteId}/buildings`)
        .set('Authorization', `Bearer ${viewerToken}`),
      request(app)
        .get(`/api/v1/buildings/${buildingId}/overview`)
        .set('Authorization', `Bearer ${visitorToken}`),
    ]);

    expect(vWrite.status).toBe(403);
    expect(vwWrite.status).toBe(403);
    expect(vRead.status).toBe(200);
    expect(vwRead.status).toBe(200);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data).toMatchObject({
      plan: null,
      latestVisit: null,
      visitCount: 0,
    });
  });

  it('supports search, pagination, and building summary counts on GET /sites', async () => {
    const res = await request(app)
      .get('/api/v1/sites?search=Alpha&page=1&pageSize=10')
      .set('Authorization', `Bearer ${viewerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBeGreaterThanOrEqual(1);
    const alpha = res.body.data.items.find(
      (s: { siteCode: string }) => s.siteCode === `${SITE_PREFIX}ALPHA`,
    );
    expect(alpha).toBeDefined();
    expect(alpha.buildingCount).toBe(1);
    expect(alpha.progressSummary.NOT_STARTED).toBe(1);
  });

  it('archives sites on DELETE, hides them by default, and rejects new buildings under archived sites', async () => {
    const delRes = await request(app)
      .delete(`/api/v1/sites/${siteId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.archivedAt).toBeTruthy();

    const defaultList = await request(app)
      .get(`/api/v1/sites?search=${SITE_PREFIX}ALPHA`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(defaultList.status).toBe(200);
    expect(defaultList.body.data.items).toHaveLength(0);

    const withArchived = await request(app)
      .get(`/api/v1/sites?search=${SITE_PREFIX}ALPHA&includeArchived=true`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(withArchived.status).toBe(200);
    expect(withArchived.body.data.items).toHaveLength(1);

    const buildUnderArchived = await request(app)
      .post(`/api/v1/sites/${siteId}/buildings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ buildingCode: 'B99', buildingName: 'Should Fail' });
    expect(buildUnderArchived.status).toBe(400);
    expect(buildUnderArchived.body.error.code).toBe('SITE_ARCHIVED');
  });
});
