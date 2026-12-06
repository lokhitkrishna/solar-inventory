import jwt from 'jsonwebtoken';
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
import { env } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import { hashPassword } from '../src/utils/password';

const TEST_DOMAIN = '@test.solar.local';
const ADMIN_EMAIL = `admin${TEST_DOMAIN}`;
const VISITOR_EMAIL = `visitor${TEST_DOMAIN}`;
const VIEWER_EMAIL = `viewer${TEST_DOMAIN}`;
const INACTIVE_EMAIL = `inactive${TEST_DOMAIN}`;
const PASSWORD = 'Password123!';

describe('Auth & Users API', () => {
  let adminId: string;
  let adminAccessToken: string;
  let adminRefreshToken: string;

  beforeAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: TEST_DOMAIN } },
    });

    const passwordHash = await hashPassword(PASSWORD);
    const [admin] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Test Admin',
          email: ADMIN_EMAIL,
          passwordHash,
          role: Role.ADMIN,
          isActive: true,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Test Visitor',
          email: VISITOR_EMAIL,
          passwordHash,
          role: Role.VISITOR,
          isActive: true,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Test Viewer',
          email: VIEWER_EMAIL,
          passwordHash,
          role: Role.VIEWER,
          isActive: true,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Inactive User',
          email: INACTIVE_EMAIL,
          passwordHash,
          role: Role.VISITOR,
          isActive: false,
        },
      }),
    ]);
    adminId = admin.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { user: { email: { endsWith: TEST_DOMAIN } } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: TEST_DOMAIN } },
    });
    await prisma.$disconnect();
  });

  it('accepts email with different case and surrounding spaces', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: `  ${ADMIN_EMAIL.toUpperCase()} `, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(ADMIN_EMAIL);
  });

  it('logs in with valid credentials and never exposes passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: ADMIN_EMAIL,
      password: PASSWORD,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(res.body.data.refreshToken).toEqual(expect.any(String));
    expect(res.body.data.user).toEqual({
      id: adminId,
      name: 'Test Admin',
      email: ADMIN_EMAIL,
      role: 'ADMIN',
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');

    adminAccessToken = res.body.data.accessToken;
    adminRefreshToken = res.body.data.refreshToken;
  });

  it('returns the exact same error message for wrong password, unknown email, and deactivated user', async () => {
    const [wrongPassRes, unknownEmailRes, inactiveRes] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: ADMIN_EMAIL,
        password: 'WrongPassword!',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: `nobody${TEST_DOMAIN}`,
        password: PASSWORD,
      }),
      request(app).post('/api/v1/auth/login').send({
        email: INACTIVE_EMAIL,
        password: PASSWORD,
      }),
    ]);

    expect(wrongPassRes.status).toBe(401);
    expect(unknownEmailRes.status).toBe(401);
    expect(inactiveRes.status).toBe(401);

    expect(wrongPassRes.body.error.message).toBe('Invalid email or password');
    expect(unknownEmailRes.body.error.message).toBe('Invalid email or password');
    expect(inactiveRes.body.error.message).toBe('Invalid email or password');
  });

  it('rejects missing, invalid, and expired access tokens with 401', async () => {
    const expiredToken = jwt.sign(
      { sub: adminId, role: Role.ADMIN },
      env.JWT_ACCESS_SECRET,
      { expiresIn: -10 },
    );

    const [noAuth, badAuth, expiredAuth] = await Promise.all([
      request(app).get('/api/v1/auth/me'),
      request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer invalid.jwt.token'),
      request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${expiredToken}`),
    ]);

    expect(noAuth.status).toBe(401);
    expect(badAuth.status).toBe(401);
    expect(expiredAuth.status).toBe(401);
  });

  it('rotates refresh tokens and revokes all user tokens on reuse', async () => {
    const rotateRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: adminRefreshToken,
    });

    expect(rotateRes.status).toBe(200);
    const newRefreshToken = rotateRes.body.data.refreshToken as string;
    expect(newRefreshToken).not.toBe(adminRefreshToken);

    // Reusing the old refresh token must fail AND revoke the newly issued one
    const reuseRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: adminRefreshToken,
    });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const afterRevokeRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: newRefreshToken,
    });
    expect(afterRevokeRes.status).toBe(401);
  });

  it('revokes refresh token on logout', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: ADMIN_EMAIL,
      password: PASSWORD,
    });
    const tokenToLogout = loginRes.body.data.refreshToken as string;

    const logoutRes = await request(app).post('/api/v1/auth/logout').send({
      refreshToken: tokenToLogout,
    });
    expect(logoutRes.status).toBe(200);

    const refreshAfterLogout = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: tokenToLogout,
    });
    expect(refreshAfterLogout.status).toBe(401);
  });

  it('forbids VISITOR and VIEWER from POST /users and GET /users with 403', async () => {
    const [visitorLogin, viewerLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: VISITOR_EMAIL,
        password: PASSWORD,
      }),
      request(app).post('/api/v1/auth/login').send({
        email: VIEWER_EMAIL,
        password: PASSWORD,
      }),
    ]);

    const visitorToken = visitorLogin.body.data.accessToken as string;
    const viewerToken = viewerLogin.body.data.accessToken as string;

    const [vPost, vGet, vwPost, vwGet] = await Promise.all([
      request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${visitorToken}`)
        .send({
          name: 'Blocked',
          email: `blocked1${TEST_DOMAIN}`,
          password: PASSWORD,
          role: 'VISITOR',
        }),
      request(app).get('/api/v1/users').set('Authorization', `Bearer ${visitorToken}`),
      request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({
          name: 'Blocked',
          email: `blocked2${TEST_DOMAIN}`,
          password: PASSWORD,
          role: 'VISITOR',
        }),
      request(app).get('/api/v1/users').set('Authorization', `Bearer ${viewerToken}`),
    ]);

    expect(vPost.status).toBe(403);
    expect(vGet.status).toBe(403);
    expect(vwPost.status).toBe(403);
    expect(vwGet.status).toBe(403);
  });

  it('allows ADMIN to create, list, and deactivate users without exposing passwordHash', async () => {
    const createRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        name: 'Created Field User',
        email: `created${TEST_DOMAIN}`,
        password: PASSWORD,
        role: 'VISITOR',
      });

    expect(createRes.status).toBe(201);
    expect(JSON.stringify(createRes.body)).not.toContain('passwordHash');
    const createdId = createRes.body.data.id as string;

    const listRes = await request(app)
      .get('/api/v1/users?search=Created')
      .set('Authorization', `Bearer ${adminAccessToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(listRes.body)).not.toContain('passwordHash');

    const deactivateRes = await request(app)
      .patch(`/api/v1/users/${createdId}/status`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ isActive: false });

    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.isActive).toBe(false);
    expect(JSON.stringify(deactivateRes.body)).not.toContain('passwordHash');
  });

  it('triggers rate limit on /auth/login after excessive attempts', async () => {
    let hit429 = false;
    for (let i = 0; i < 12; i += 1) {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: ADMIN_EMAIL,
        password: 'WrongPassword!',
      });
      if (res.status === 429) {
        hit429 = true;
        expect(res.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});
