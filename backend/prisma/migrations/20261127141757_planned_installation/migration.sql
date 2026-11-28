-- CreateEnum
CREATE TYPE "EquipmentType" AS ENUM ('MODULE', 'INVERTER', 'ACDB', 'OTHER');

-- CreateTable
CREATE TABLE "plan_versions" (
    "id" UUID NOT NULL,
    "building_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "change_note" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_items" (
    "id" UUID NOT NULL,
    "plan_version_id" UUID NOT NULL,
    "equipment_type" "EquipmentType" NOT NULL,
    "make" TEXT,
    "specification" TEXT,
    "capacity" DOUBLE PRECISION,
    "capacity_unit" TEXT,
    "quantity" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "plan_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plan_versions_building_id_idx" ON "plan_versions"("building_id");

-- CreateIndex
CREATE UNIQUE INDEX "plan_versions_building_id_version_key" ON "plan_versions"("building_id", "version");

-- CreateIndex
CREATE INDEX "plan_items_plan_version_id_idx" ON "plan_items"("plan_version_id");

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_plan_version_id_fkey" FOREIGN KEY ("plan_version_id") REFERENCES "plan_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Partial unique index: only one plan_version per building can have is_current = true
CREATE UNIQUE INDEX "plan_versions_one_current_per_building_idx"
ON "plan_versions" ("building_id")
WHERE "is_current" = true;

-- Check constraint: plan item quantity must be >= 0
ALTER TABLE "plan_items"
ADD CONSTRAINT "plan_items_quantity_non_negative" CHECK ("quantity" >= 0);
