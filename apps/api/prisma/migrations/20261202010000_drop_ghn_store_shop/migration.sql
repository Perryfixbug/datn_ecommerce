-- Chỉ tính phí GHN bằng shop của sàn: bỏ shop GHN theo cửa hàng. Cột có thể đã
-- được tạo bởi bản nháp trước của migration 20261202000000_ghn_shipping.
ALTER TABLE "CuaHang"
  DROP COLUMN IF EXISTS "ghnShopId",
  DROP COLUMN IF EXISTS "ghnDistrictId",
  DROP COLUMN IF EXISTS "ghnWardCode";
