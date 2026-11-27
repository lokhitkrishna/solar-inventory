import { BuildingStatus, Role, SiteStatus } from '@prisma/client';
import { prisma } from '../src/config/prisma';
import { writeAudit } from '../src/services/audit.service';

async function main(): Promise<void> {
  const admin = await prisma.user.findFirst({
    where: { role: Role.ADMIN },
    select: { id: true, email: true },
  });

  if (!admin) {
    throw new Error('No ADMIN user found. Run `npm run seed:admin` first.');
  }

  let site = await prisma.site.findUnique({
    where: { siteCode: 'KGMU' },
    select: { id: true, siteCode: true, institutionName: true },
  });

  if (!site) {
    site = await prisma.$transaction(async (tx) => {
      const created = await tx.site.create({
        data: {
          siteCode: 'KGMU',
          institutionName: 'KGMU Lucknow',
          address: 'Shah Mina Road, Chowk',
          city: 'Lucknow',
          state: 'Uttar Pradesh',
          latitude: 26.8693,
          longitude: 80.9163,
          status: SiteStatus.ACTIVE,
          createdById: admin.id,
        },
        select: { id: true, siteCode: true, institutionName: true },
      });

      await writeAudit(
        {
          userId: admin.id,
          action: 'SITE_CREATED',
          entityType: 'SITE',
          entityId: created.id,
          changes: { source: 'seed:demo-sites', siteCode: created.siteCode },
        },
        tx,
      );

      return created;
    });
    console.log(`Created demo site: ${site.institutionName} (${site.siteCode})`);
  } else {
    console.log(`Demo site ${site.siteCode} already exists.`);
  }

  let createdCount = 0;
  for (let i = 1; i <= 20; i += 1) {
    const code = `B${String(i).padStart(2, '0')}`;
    const existing = await prisma.building.findUnique({
      where: {
        siteId_buildingCode: {
          siteId: site.id,
          buildingCode: code,
        },
      },
      select: { id: true },
    });

    if (!existing) {
      await prisma.building.create({
        data: {
          siteId: site.id,
          buildingCode: code,
          buildingName: `KGMU Building ${code}`,
          description: `Rooftop solar installation block ${code}`,
          status: BuildingStatus.NOT_STARTED,
        },
      });
      createdCount += 1;
    }
  }

  console.log(`Demo buildings ready for KGMU (created ${createdCount}, total 20).`);
}

main()
  .catch((err) => {
    console.error('Demo seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
