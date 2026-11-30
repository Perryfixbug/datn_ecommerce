-- Mã nghiệp vụ công khai cho URL storefront: URL trình duyệt dùng slug từ tên
-- cộng mã nghiệp vụ thay cho ID số nội bộ. Frontend tách mã ở dấu "-" cuối nên
-- mã chỉ gồm chữ in hoa và số, không có dấu gạch.
-- Chỉ cập nhật dữ liệu, không thêm/sửa cột: dòng có mã NULL hoặc không khớp
-- ^[A-Z0-9]+$ được cấp mã mới = tiền tố + 12 ký tự hex in hoa (14 ký tự, nằm
-- trong VARCHAR(20)). Mỗi mã được kiểm tra trùng trước khi ghi để giữ hợp lệ
-- các unique index uq_*_ma*. KhieuNai không có cột mã nên không xử lý ở đây.
BEGIN;

DO $$
DECLARE
  muc RECORD;
  dong RECORD;
  ma TEXT;
  trung BOOLEAN;
BEGIN
  FOR muc IN
    SELECT * FROM (VALUES
      ('SanPham', 'maSanPham', 'SP'),
      ('CuaHang', 'maShop', 'CH'),
      ('DonHang', 'maDonHang', 'DH'),
      ('DonHangRieng', 'maDonHangRieng', 'DS'),
      ('BaoCao', 'maBaoCao', 'BC'),
      ('TranhChap', 'maTranhChap', 'TC'),
      ('HoanHang', 'maHoanHang', 'HH')
    ) AS bang(ten, cot, tien_to)
  LOOP
    FOR dong IN EXECUTE format(
      'SELECT ctid AS vi_tri FROM %I WHERE %I IS NULL OR %I !~ ''^[A-Z0-9]+$''',
      muc.ten, muc.cot, muc.cot
    )
    LOOP
      -- Sinh lại khi trùng (xác suất rất thấp) để không vi phạm unique index.
      LOOP
        ma := muc.tien_to || upper(substr(md5(random()::text || clock_timestamp()::text || dong.vi_tri::text), 1, 12));
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I WHERE %I = $1)', muc.ten, muc.cot)
          INTO trung USING ma;
        EXIT WHEN NOT trung;
      END LOOP;
      EXECUTE format('UPDATE %I SET %I = $1 WHERE ctid = $2', muc.ten, muc.cot)
        USING ma, dong.vi_tri;
    END LOOP;
  END LOOP;
END
$$;

COMMIT;
