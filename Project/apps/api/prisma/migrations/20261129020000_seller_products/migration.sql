BEGIN;
ALTER TABLE "SanPham"
  ADD COLUMN "deletedAt" TIMESTAMPTZ(3),
  ADD COLUMN "details" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "BienThe" ADD COLUMN "deletedAt" TIMESTAMPTZ(3);
DROP INDEX "uq_bienthe_idsanpham";
CREATE UNIQUE INDEX "uq_bienthe_idsanpham_active"
  ON "BienThe" ("idSanPham", "thuocTinh") WHERE "deletedAt" IS NULL;
COMMIT;
