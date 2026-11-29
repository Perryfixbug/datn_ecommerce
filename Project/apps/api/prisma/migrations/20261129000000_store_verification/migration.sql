BEGIN;

ALTER TABLE "CuaHang"
  ADD COLUMN "trangThaiXacMinh" VARCHAR(30) NOT NULL DEFAULT 'ChuaNop',
  ADD COLUMN "lyDoTuChoi" VARCHAR(500),
  ADD COLUMN "thoiGianNop" TIMESTAMPTZ(3),
  ADD COLUMN "thoiGianDuyet" TIMESTAMPTZ(3),
  ADD CONSTRAINT "ck_cuahang_xacminh" CHECK (
    "trangThaiXacMinh" IN ('ChuaNop', 'ChoDuyet', 'DaXacMinh', 'TuChoi')
  );

-- Khôi phục quyết định có ID cửa hàng từ nhật ký Admin.
WITH latest AS (
  SELECT DISTINCT ON ("resourceId") "resourceId", "nextStatus", "reason", "createdAt"
  FROM "AuditLog"
  WHERE "resourceType" = 'store'
    AND (("action" = 'approval' AND "nextStatus" = 'DaXacMinh')
      OR ("action" = 'rejection' AND "nextStatus" = 'TuChoi'))
  ORDER BY "resourceId", "createdAt" DESC, "id" DESC
)
UPDATE "CuaHang" AS store
SET "trangThaiXacMinh" = latest."nextStatus",
    "lyDoTuChoi" = CASE WHEN latest."nextStatus" = 'TuChoi' THEN latest."reason" END,
    "thoiGianDuyet" = latest."createdAt"
FROM latest
WHERE store."idCuaHang" = latest."resourceId";

-- Dữ liệu cấp người bán chỉ đủ căn cứ khi người bán có đúng một cửa hàng.
WITH single_store AS (
  SELECT "idNguoiBan" FROM "CuaHang" GROUP BY "idNguoiBan" HAVING COUNT(*) = 1
)
UPDATE "CuaHang" AS store
SET "trangThaiXacMinh" = CASE WHEN store."thoiGianDuyet" IS NULL
      THEN seller."trangThaiXacMinh" ELSE store."trangThaiXacMinh" END,
    "lyDoTuChoi" = CASE WHEN store."thoiGianDuyet" IS NULL
      THEN seller."lyDoTuChoi" ELSE store."lyDoTuChoi" END,
    "thoiGianNop" = seller."thoiGianNop" AT TIME ZONE 'UTC',
    "thoiGianDuyet" = COALESCE(store."thoiGianDuyet", seller."thoiGianDuyet" AT TIME ZONE 'UTC')
FROM "NguoiBan" AS seller
JOIN single_store ON single_store."idNguoiBan" = seller."idNguoiBan"
WHERE store."idNguoiBan" = seller."idNguoiBan";

CREATE INDEX "ix_cuahang_xacminh" ON "CuaHang"("trangThaiXacMinh", "thoiGianNop");

COMMIT;
