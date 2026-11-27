import { Role } from '@prisma/client';
import { env } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import { writeAudit } from '../src/services/audit.service';
import { hashPassword } from '../src/utils/password';

async function main(): Promise<void> {
  const existingAdmin = await prisma.user.findFirst({
    where: { role: Role.ADMIN },
    select: { id: true, email: true },
  });

  if (existingAdmin) {
    console.log(`Admin already exists (${existingAdmin.email}); skipping seed.`);
    return;
  }

  if (!env.SEED_ADMIN_EMAIL || !env.SEED_ADMIN_PASSWORD) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set to seed admin');
  }

  const email = env.SEED_ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);

  const admin = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: 'System Admin',
        email,
        passwordHash,
        role: Role.ADMIN,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    await writeAudit(
      {
        userId: created.id,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: created.id,
        changes: { source: 'seed:admin', role: created.role },
      },
      tx,
    );

    return created;
  });

  console.log(`Seeded initial ADMIN user: ${admin.email} (${admin.id})`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
