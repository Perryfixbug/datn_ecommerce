-- Khối lượng (gram) và kích thước (cm) từng biến thể để tính phí GHN. Dữ liệu
-- cũ nhận giá trị mặc định; giới hạn theo API tạo đơn GHN (≤ 50 kg, ≤ 200 cm/cạnh).
ALTER TABLE "BienThe"
  ADD COLUMN "khoiLuong" INTEGER NOT NULL DEFAULT 5000,
  ADD COLUMN "chieuDai" INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN "chieuRong" INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN "chieuCao" INTEGER NOT NULL DEFAULT 50,
  ADD CONSTRAINT "ck_bienthe_khoiluong" CHECK ("khoiLuong" BETWEEN 1 AND 50000),
  ADD CONSTRAINT "ck_bienthe_kichthuoc"
    CHECK ("chieuDai" BETWEEN 1 AND 200 AND "chieuRong" BETWEEN 1 AND 200 AND "chieuCao" BETWEEN 1 AND 200);
