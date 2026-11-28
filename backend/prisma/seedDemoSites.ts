import { BuildingStatus, EquipmentType, Role, SiteStatus } from '@prisma/client';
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
  let b01Id: string | null = null;

  for (let i = 1; i <= 20; i += 1) {
    const code = `B${String(i).padStart(2, '0')}`;
    let building = await prisma.building.findUnique({
      where: {
        siteId_buildingCode: {
          siteId: site.id,
          buildingCode: code,
        },
      },
      select: { id: true },
    });

    if (!building) {
      building = await prisma.building.create({
        data: {
          siteId: site.id,
          buildingCode: code,
          buildingName: `KGMU Building ${code}`,
          description: `Rooftop solar installation block ${code}`,
          status: BuildingStatus.NOT_STARTED,
        },
        select: { id: true },
      });
      createdCount += 1;
    }

    if (code === 'B01') {
      b01Id = building.id;
    }
  }

  console.log(`Demo buildings ready for KGMU (created ${createdCount}, total 20).`);

  if (b01Id) {
    const existingPlan = await prisma.planVersion.findFirst({
      where: { buildingId: b01Id },
      select: { id: true },
    });

    if (!existingPlan) {
      await prisma.$transaction(async (tx) => {
        const plan = await tx.planVersion.create({
          data: {
            buildingId: b01Id!,
            version: 1,
            isCurrent: true,
            changeNote: 'Initial KGMU B01 solar plan',
            createdById: admin.id,
            items: {
              create: [
                {
                  equipmentType: EquipmentType.MODULE,
                  make: 'Waaree',
                  specification: 'Mono PERC Bifacial',
                  capacity: 580,
                  capacityUnit: 'Wp',
                  quantity: 250,
                  sortOrder: 0,
                },
                {
                  equipmentType: EquipmentType.INVERTER,
                  make: 'Sungrow',
                  specification: 'Three-phase String Inverter',
                  capacity: 50,
                  capacityUnit: 'kW',
                  quantity: 6,
                  sortOrder: 1,
                },
                {
                  equipmentType: EquipmentType.ACDB,
                  make: 'L&T',
                  specification: '3-Phase AC Distribution Box with SPD',
                  capacity: 150,
                  capacityUnit: 'kW',
                  quantity: 2,
                  sortOrder: 2,
                },
              ],
            },
          },
          select: { id: true },
        });

        await writeAudit(
          {
            userId: admin.id,
            action: 'PLAN_CREATED',
            entityType: 'PLAN_VERSION',
            entityId: plan.id,
            changes: { source: 'seed:demo-sites', buildingCode: 'B01', version: 1 },
          },
          tx,
        );
      });
      console.log('Seeded realistic v1 plan for KGMU Building B01.');
    } else {
      console.log('KGMU Building B01 already has a planned installation.');
    }
  }
}

main()
  .catch((err) => {
    console.error('Demo seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
