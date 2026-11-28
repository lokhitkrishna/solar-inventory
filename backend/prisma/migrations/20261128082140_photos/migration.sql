-- CreateEnum
CREATE TYPE "PhotoCategory" AS ENUM ('SOLAR_MODULES', 'INVERTER', 'ACDB', 'INSTALLATION_AREA', 'OTHER');

-- CreateTable
CREATE TABLE "photos" (
    "id" UUID NOT NULL,
    "visit_id" UUID NOT NULL,
    "building_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "category" "PhotoCategory" NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "accuracy_meters" DOUBLE PRECISION,
    "captured_at" TIMESTAMP(3) NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "file_size" INTEGER NOT NULL,
    "mime_type" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "client_photo_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "photos_storage_key_key" ON "photos"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "photos_client_photo_id_key" ON "photos"("client_photo_id");

-- CreateIndex
CREATE INDEX "photos_visit_id_idx" ON "photos"("visit_id");

-- CreateIndex
CREATE INDEX "photos_building_id_idx" ON "photos"("building_id");

-- CreateIndex
CREATE INDEX "photos_captured_at_idx" ON "photos"("captured_at");

-- AddForeignKey
ALTER TABLE "photos" ADD CONSTRAINT "photos_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photos" ADD CONSTRAINT "photos_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photos" ADD CONSTRAINT "photos_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
