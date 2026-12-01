-- Bất biến danh mục cửa hàng hai cấp: sản phẩm thuộc danh mục con thì cũng
-- thuộc danh mục cha. API giữ bất biến này từ nay; migration bổ sung liên kết
-- còn thiếu cho dữ liệu cũ.
-- Chỉ thêm dữ liệu vào ChiTietDanhMuc, không thêm/sửa cột hay ràng buộc. Danh
-- mục cha cùng cửa hàng với danh mục con (khóa ngoại idCuaHang, idDanhMucShopCha)
-- nên liên kết mới vẫn thỏa khóa ngoại tới SanPham và DanhMucShop. Khóa chính
-- (idSanPham, idDanhMucShop) được kiểm tra bằng NOT EXISTS và ON CONFLICT.
BEGIN;

INSERT INTO "ChiTietDanhMuc" ("idSanPham", "idDanhMucShop", "idCuaHang")
SELECT DISTINCT con."idSanPham", dm."idDanhMucShopCha", con."idCuaHang"
FROM "ChiTietDanhMuc" con
JOIN "DanhMucShop" dm
  ON dm."idDanhMucShop" = con."idDanhMucShop"
  AND dm."idCuaHang" = con."idCuaHang"
WHERE dm."idDanhMucShopCha" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "ChiTietDanhMuc" cha
    WHERE cha."idSanPham" = con."idSanPham"
      AND cha."idDanhMucShop" = dm."idDanhMucShopCha"
  )
ON CONFLICT DO NOTHING;

COMMIT;
