ALTER TABLE "NguoiDung" ADD COLUMN "amazonReviewerId" VARCHAR(100);
CREATE UNIQUE INDEX "uq_nguoidung_amazon_reviewer" ON "NguoiDung"("amazonReviewerId");
ALTER TABLE "SanPham" ADD COLUMN "amazonAsin" VARCHAR(20);
CREATE UNIQUE INDEX "uq_sanpham_amazon_asin" ON "SanPham"("amazonAsin");
ALTER TABLE "DanhGia" ADD COLUMN "amazonReviewKey" VARCHAR(128);
CREATE UNIQUE INDEX "uq_danhgia_amazon_review_key" ON "DanhGia"("amazonReviewKey");
CREATE TABLE "AmazonImportRun" (
  "id" VARCHAR(64) NOT NULL,
  "sourceVersion" VARCHAR(50) NOT NULL,
  "metadataFile" VARCHAR(500) NOT NULL,
  "reviewsFile" VARCHAR(500) NOT NULL,
  "exchangeRate" DECIMAL(12,2) NOT NULL,
  "status" VARCHAR(30) NOT NULL,
  "metadataCount" INTEGER NOT NULL DEFAULT 0,
  "reviewCount" INTEGER NOT NULL DEFAULT 0,
  "importedProductCount" INTEGER NOT NULL DEFAULT 0,
  "importedUserCount" INTEGER NOT NULL DEFAULT 0,
  "importedReviewCount" INTEGER NOT NULL DEFAULT 0,
  "errorSummary" JSONB,
  "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMPTZ(3),
  CONSTRAINT "pk_amazon_import_run" PRIMARY KEY ("id")
);
CREATE INDEX "ix_amazon_import_status_time" ON "AmazonImportRun"("status", "startedAt");
