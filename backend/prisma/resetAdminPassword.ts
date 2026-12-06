import { Role } from '@prisma/client';
import { env } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import { writeAudit } from '../src/services/audit.service';
import { hashPassword } from '../src/utils/password';

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    throw new Error('Refusing to run in production without --force');
  }
  if (!env.SEED_ADMIN_EMAIL || !env.SEED_ADMIN_PASSWORD) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set');
  }

  const email = env.SEED_ADMIN_EMAIL.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new Error(`No user with email ${email}; run npm run seed:admin first`);
  }
  if (user.role !== Role.ADMIN) {
    throw new Error(`${email} is not an ADMIN; refusing to reset`);
  }

  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, isActive: true } });
    await tx.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAudit(
      {
        userId: user.id,
        action: 'PASSWORD_RESET',
        entityType: 'USER',
        entityId: user.id,
        changes: { source: 'reset:admin-password' },
      },
      tx,
    );
  });

  console.log(`Password reset for ${email}; refresh tokens revoked.`);
}

main()
  .catch((err) => {
    console.error('Reset failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
