-- Ảnh đại diện người mua: URL ảnh Cloudinary (hoặc https bất kỳ), NULL khi chưa
-- có ảnh. Chỉ thêm một cột cho phép NULL, không đổi dữ liệu hay ràng buộc cũ.
BEGIN;

ALTER TABLE "NguoiMua" ADD COLUMN "anhDaiDien" VARCHAR(255);

COMMIT;
