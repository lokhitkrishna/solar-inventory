import { Role } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import {
  generateOpaqueRefreshToken,
  hashRefreshToken,
  signAccessToken,
} from '../utils/jwt';
import { verifyGoogleIdToken } from '../utils/googleVerifier';
import { verifyPassword } from '../utils/password';
import { writeAudit } from './audit.service';

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthTokensResult {
  accessToken: string;
  refreshToken: string;
  user: AuthUserDto;
}

function getRefreshExpiresAt(): Date {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.REFRESH_TOKEN_TTL_DAYS);
  return expiresAt;
}

export async function loginUser(
  email: string,
  password: string,
  deviceId?: string,
): Promise<AuthTokensResult> {
  const genericError = new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      passwordHash: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw genericError;
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    throw genericError;
  }

  return issueSession(user, deviceId, 'password');
}

type SessionUser = Pick<AuthUserDto, 'id' | 'name' | 'email' | 'role'>;

async function issueSession(
  user: SessionUser,
  deviceId: string | undefined,
  method: 'password' | 'google',
): Promise<AuthTokensResult> {
  const refreshToken = generateOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);

  await prisma.$transaction(async (tx) => {
    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        deviceId: deviceId ?? null,
        expiresAt: getRefreshExpiresAt(),
      },
    });

    if (user.role === Role.ADMIN) {
      await writeAudit(
        {
          userId: user.id,
          action: 'ADMIN_LOGIN',
          entityType: 'USER',
          entityId: user.id,
          changes: { deviceId: deviceId ?? null, method },
        },
        tx,
      );
    }
  });

  const accessToken = signAccessToken({ sub: user.id, role: user.role });

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

/**
 * Sign in with a Google ID token. Only users the admin has already created
 * (matched by verified email, then pinned to the Google account id) may sign in.
 */
export async function loginWithGoogle(
  idToken: string,
  deviceId?: string,
): Promise<AuthTokensResult> {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError(503, 'GOOGLE_NOT_CONFIGURED', 'Google sign-in is not configured');
  }
  const genericError = new AppError(
    401,
    'INVALID_CREDENTIALS',
    'This Google account is not registered. Ask your administrator to add it.',
  );

  const identity = await verifyGoogleIdToken(idToken);
  if (!identity || !identity.emailVerified) {
    throw genericError;
  }
  const email = identity.email.trim().toLowerCase();
  const select = {
    id: true,
    name: true,
    email: true,
    role: true,
    isActive: true,
    googleSub: true,
  } as const;

  let user = await prisma.user.findUnique({ where: { googleSub: identity.sub }, select });
  if (!user) {
    user = await prisma.user.findUnique({ where: { email }, select });
    // An account already linked to a different Google id must not be taken over.
    if (user && user.googleSub && user.googleSub !== identity.sub) {
      throw genericError;
    }
  }
  if (!user || !user.isActive) {
    throw genericError;
  }

  if (!user.googleSub) {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { googleSub: identity.sub } });
      await writeAudit(
        {
          userId: user.id,
          action: 'GOOGLE_LINKED',
          entityType: 'USER',
          entityId: user.id,
          changes: { email },
        },
        tx,
      );
    });
  }

  return issueSession(user, deviceId, 'google');
}

export async function refreshSession(
  rawRefreshToken: string,
  deviceId?: string,
): Promise<AuthTokensResult> {
  const tokenHash = hashRefreshToken(rawRefreshToken);

  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
  }

  // Reuse detection: if an already-revoked token is presented, revoke all active tokens for this user
  if (existing.revokedAt !== null) {
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'Refresh token reuse detected');
  }

  if (existing.expiresAt <= new Date()) {
    throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired');
  }

  if (!existing.user.isActive) {
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new AppError(401, 'UNAUTHORIZED', 'Account is deactivated');
  }

  const newRefreshToken = generateOpaqueRefreshToken();
  const newTokenHash = hashRefreshToken(newRefreshToken);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const created = await tx.refreshToken.create({
      data: {
        userId: existing.userId,
        tokenHash: newTokenHash,
        deviceId: deviceId ?? existing.deviceId,
        expiresAt: getRefreshExpiresAt(),
      },
      select: { id: true },
    });

    await tx.refreshToken.update({
      where: { id: existing.id },
      data: {
        revokedAt: now,
        replacedById: created.id,
      },
    });
  });

  const accessToken = signAccessToken({
    sub: existing.user.id,
    role: existing.user.role,
  });

  return {
    accessToken,
    refreshToken: newRefreshToken,
    user: {
      id: existing.user.id,
      name: existing.user.name,
      email: existing.user.email,
      role: existing.user.role,
    },
  };
}

export async function logoutSession(rawRefreshToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(rawRefreshToken);

  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
