-- Bình luận livestream không lưu vào database nữa (R-26): nội dung chỉ nằm tạm trong
-- Redis khi phiên đang phát và được đẩy tới người xem qua SSE. Phiên chỉ giữ số bình
-- luận để người bán xem lại trong lịch sử.
ALTER TABLE "PhienLive" ADD COLUMN "soBinhLuan" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PhienLive" ADD CONSTRAINT "ck_phienlive_sobinhluan" CHECK ("soBinhLuan" >= 0);

-- Giữ số bình luận của các phiên cũ trước khi bỏ bảng.
UPDATE "PhienLive" AS p
SET "soBinhLuan" = c.total
FROM (
  SELECT "idPhien", COUNT(*)::INTEGER AS total
  FROM "BinhLuanLive"
  GROUP BY "idPhien"
) AS c
WHERE p."idPhien" = c."idPhien";

DROP TABLE "BinhLuanLive";
