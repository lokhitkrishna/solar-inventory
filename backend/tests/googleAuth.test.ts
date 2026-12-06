import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5433/solar_inventory?schema=public';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-at-least-32-characters-long';
process.env.GOOGLE_CLIENT_ID = 'test-web-client.apps.googleusercontent.com';

const mockVerify = jest.fn();
jest.mock('../src/utils/googleVerifier', () => ({
  verifyGoogleIdToken: (token: string) => mockVerify(token),
}));

import { Role } from '@prisma/client';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { hashPassword } from '../src/utils/password';

const TEST_DOMAIN = '@gtest.solar.local';
const USER_EMAIL = `field${TEST_DOMAIN}`;
const INACTIVE_EMAIL = `gone${TEST_DOMAIN}`;
const LINKED_EMAIL = `linked${TEST_DOMAIN}`;

describe('Google sign-in', () => {
  beforeAll(async () => {
    await prisma.auditLog.deleteMany({ where: { user: { email: { endsWith: TEST_DOMAIN } } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
    const passwordHash = await hashPassword('Password123!');
    await prisma.user.createMany({
      data: [
        { name: 'Field User', email: USER_EMAIL, passwordHash, role: Role.USER },
        { name: 'Gone User', email: INACTIVE_EMAIL, passwordHash, role: Role.USER, isActive: false },
        {
          name: 'Linked User',
          email: LINKED_EMAIL,
          passwordHash,
          role: Role.USER,
          googleSub: 'google-sub-original',
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { user: { email: { endsWith: TEST_DOMAIN } } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: TEST_DOMAIN } } });
    await prisma.$disconnect();
  });

  beforeEach(() => mockVerify.mockReset());

  const google = (idToken = 'fake-id-token') =>
    request(app).post('/api/v1/auth/google').send({ idToken });

  it('signs in an admin-created user, matching email case-insensitively, and links the Google id', async () => {
    mockVerify.mockResolvedValue({ sub: 'google-sub-1', email: 'Field@GTest.Solar.Local', emailVerified: true });

    const res = await google();
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(res.body.data.refreshToken).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({ email: USER_EMAIL, role: 'USER' });

    const user = await prisma.user.findUnique({ where: { email: USER_EMAIL } });
    expect(user?.googleSub).toBe('google-sub-1');
  });

  it('rejects a Google account the admin has not added', async () => {
    mockVerify.mockResolvedValue({ sub: 'google-sub-x', email: `stranger${TEST_DOMAIN}`, emailVerified: true });
    const res = await google();
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(await prisma.user.findUnique({ where: { email: `stranger${TEST_DOMAIN}` } })).toBeNull();
  });

  it('rejects an invalid token, an unverified email, and a deactivated user', async () => {
    mockVerify.mockResolvedValueOnce(null);
    expect((await google()).status).toBe(401);

    mockVerify.mockResolvedValueOnce({ sub: 'google-sub-2', email: USER_EMAIL, emailVerified: false });
    expect((await google()).status).toBe(401);

    mockVerify.mockResolvedValueOnce({ sub: 'google-sub-3', email: INACTIVE_EMAIL, emailVerified: true });
    expect((await google()).status).toBe(401);
  });

  it('refuses a different Google account for a user already linked to another', async () => {
    mockVerify.mockResolvedValue({ sub: 'google-sub-attacker', email: LINKED_EMAIL, emailVerified: true });
    const res = await google();
    expect(res.status).toBe(401);
    const user = await prisma.user.findUnique({ where: { email: LINKED_EMAIL } });
    expect(user?.googleSub).toBe('google-sub-original');
  });

  it('returns 400 when idToken is missing', async () => {
    const res = await request(app).post('/api/v1/auth/google').send({});
    expect(res.status).toBe(400);
    expect(mockVerify).not.toHaveBeenCalled();
  });
});
