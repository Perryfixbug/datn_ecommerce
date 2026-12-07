-- Người bán nhập khối lượng/kích thước thật của kiện hàng, không bị giới hạn
-- theo GHN (≤ 50 kg, ≤ 200 cm/cạnh); khi báo phí GHN mới kẹp về mức tối đa.
-- Giữ trần rộng (1 tấn, 10 m/cạnh) để chặn số nhập nhầm.
ALTER TABLE "BienThe"
  DROP CONSTRAINT "ck_bienthe_khoiluong",
  DROP CONSTRAINT "ck_bienthe_kichthuoc",
  ADD CONSTRAINT "ck_bienthe_khoiluong" CHECK ("khoiLuong" BETWEEN 1 AND 1000000),
  ADD CONSTRAINT "ck_bienthe_kichthuoc"
    CHECK ("chieuDai" BETWEEN 1 AND 1000 AND "chieuRong" BETWEEN 1 AND 1000 AND "chieuCao" BETWEEN 1 AND 1000);
