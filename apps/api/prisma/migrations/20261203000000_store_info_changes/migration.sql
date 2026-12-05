-- Yêu cầu đổi tên/SĐT/địa chỉ cửa hàng đã xác minh, chờ sàn duyệt. Cửa hàng vẫn
-- bán với thông tin cũ cho tới khi duyệt; duyệt thì chép giá trị vào CuaHang.
CREATE TABLE "YeuCauDoiCuaHang" (
  "idYeuCau" BIGINT NOT NULL,
  "idCuaHang" BIGINT NOT NULL,
  "tenShop" VARCHAR(100),
  "soDienThoai" VARCHAR(15),
  "tinh" VARCHAR(100),
  "maTinh" VARCHAR(2),
  "xa" VARCHAR(100),
  "diaChiChiTiet" VARCHAR(255),
  "trangThai" VARCHAR(30) NOT NULL DEFAULT 'ChoDuyet',
  "lyDoTuChoi" VARCHAR(500),
  "idNguoiDuyet" BIGINT,
  "thoiGianGui" TIMESTAMPTZ(3) NOT NULL,
  "thoiGianDuyet" TIMESTAMPTZ(3),
  CONSTRAINT "pk_yeucaudoicuahang" PRIMARY KEY ("idYeuCau"),
  CONSTRAINT "ck_yeucaudoi_trangthai"
    CHECK ("trangThai" IN ('ChoDuyet', 'DaDuyet', 'TuChoi', 'DaHuy')),
  CONSTRAINT "ck_yeucaudoi_matinh" CHECK ("maTinh" IS NULL OR "maTinh" ~ '^[0-9]{2}$'),
  CONSTRAINT "YeuCauDoiCuaHang_idCuaHang_fkey" FOREIGN KEY ("idCuaHang")
    REFERENCES "CuaHang" ("idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "YeuCauDoiCuaHang_idNguoiDuyet_fkey" FOREIGN KEY ("idNguoiDuyet")
    REFERENCES "NhanVienSan" ("idNhanVien") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE INDEX "ix_yeucaudoi_cuahang" ON "YeuCauDoiCuaHang" ("idCuaHang", "thoiGianGui");
CREATE INDEX "ix_yeucaudoi_trangthai" ON "YeuCauDoiCuaHang" ("trangThai", "thoiGianGui");
-- Mỗi cửa hàng chỉ một yêu cầu đang chờ duyệt.
CREATE UNIQUE INDEX "uq_yeucaudoi_cho_duyet" ON "YeuCauDoiCuaHang" ("idCuaHang")
  WHERE "trangThai" = 'ChoDuyet';
