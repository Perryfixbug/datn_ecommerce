-- Giả lập giao hàng (R-13): khi người bán chuyển Đang giao, hệ thống bốc mốc giao
-- xong ngẫu nhiên 2–5 ngày sau; đến mốc thì đơn shop tự chuyển Đã giao.
ALTER TABLE "DonHangRieng" ADD COLUMN "hanGiaoGiaLap" TIMESTAMPTZ(3);

-- Đơn đang giao có sẵn: bốc mốc từ lúc bàn giao (hoặc lần cập nhật cuối).
UPDATE "DonHangRieng"
SET "hanGiaoGiaLap" = date_trunc(
  'second',
  COALESCE("thoiGianBanGiao", "updatedAt") + (2 + random() * 3) * INTERVAL '1 day'
)
WHERE "trangThaiDon" = 'DangGiao';

-- Ngày giao dự kiến (hiện cho người mua/người bán) theo giờ Việt Nam.
UPDATE "DonHangRieng"
SET "ngayGiaoDuKien" = ("hanGiaoGiaLap" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
WHERE "trangThaiDon" = 'DangGiao' AND "hanGiaoGiaLap" IS NOT NULL;

CREATE INDEX "ix_dhr_giaogialap" ON "DonHangRieng" ("trangThaiDon", "hanGiaoGiaLap");
