-- Livestream bán hàng qua MediaMTX tự vận hành (S-055–S-058, C-067–C-069). Video không
-- đi qua API; bảng chỉ lưu phiên (kèm stream key riêng), sản phẩm và bình luận.
CREATE TABLE "PhienLive" (
  "idPhien" BIGINT NOT NULL,
  "idCuaHang" BIGINT NOT NULL,
  "tieuDe" VARCHAR(150) NOT NULL,
  "anhBia" VARCHAR(255) NOT NULL,
  "nguonPhat" VARCHAR(10) NOT NULL,
  "khoaPhat" VARCHAR(64) NOT NULL,
  "trangThai" VARCHAR(20) NOT NULL DEFAULT 'ChuanBi',
  "idSanPhamGhim" BIGINT,
  "luotXemHienTai" INTEGER NOT NULL DEFAULT 0,
  "luotXemCaoNhat" INTEGER NOT NULL DEFAULT 0,
  "batDauLuc" TIMESTAMPTZ(3),
  "ketThucLuc" TIMESTAMPTZ(3),
  "matTinHieuLuc" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_phienlive" PRIMARY KEY ("idPhien"),
  CONSTRAINT "uq_phienlive_idphien" UNIQUE ("idPhien", "idCuaHang"),
  CONSTRAINT "uq_phienlive_khoaphat" UNIQUE ("khoaPhat"),
  CONSTRAINT "ck_phienlive_trangthai"
    CHECK ("trangThai" IN ('ChuanBi', 'DangPhat', 'DaKetThuc')),
  CONSTRAINT "ck_phienlive_nguonphat" CHECK ("nguonPhat" IN ('OBS', 'Camera')),
  CONSTRAINT "ck_phienlive_luotxem"
    CHECK ("luotXemHienTai" >= 0 AND "luotXemCaoNhat" >= 0),
  CONSTRAINT "PhienLive_idCuaHang_fkey" FOREIGN KEY ("idCuaHang")
    REFERENCES "CuaHang" ("idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE INDEX "ix_phienlive_shop_time" ON "PhienLive" ("idCuaHang", "createdAt");
CREATE INDEX "ix_phienlive_trangthai" ON "PhienLive" ("trangThai", "batDauLuc");
-- Mỗi gian hàng chỉ một phiên chưa kết thúc.
CREATE UNIQUE INDEX "uq_phienlive_dang_mo" ON "PhienLive" ("idCuaHang")
  WHERE "trangThai" <> 'DaKetThuc';

CREATE TABLE "SanPhamLive" (
  "idPhien" BIGINT NOT NULL,
  "idSanPham" BIGINT NOT NULL,
  "idCuaHang" BIGINT NOT NULL,
  "thuTu" SMALLINT NOT NULL,
  CONSTRAINT "pk_sanphamlive" PRIMARY KEY ("idPhien", "idSanPham"),
  CONSTRAINT "uq_sanphamlive_thutu" UNIQUE ("idPhien", "thuTu"),
  CONSTRAINT "ck_spl_thutu" CHECK ("thuTu" BETWEEN 0 AND 19),
  CONSTRAINT "SanPhamLive_idPhien_idCuaHang_fkey" FOREIGN KEY ("idPhien", "idCuaHang")
    REFERENCES "PhienLive" ("idPhien", "idCuaHang") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "SanPhamLive_idSanPham_idCuaHang_fkey" FOREIGN KEY ("idSanPham", "idCuaHang")
    REFERENCES "SanPham" ("idSanPham", "idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE TABLE "BinhLuanLive" (
  "idBinhLuan" BIGINT NOT NULL,
  "idPhien" BIGINT NOT NULL,
  "idNguoiDung" BIGINT NOT NULL,
  "noiDung" VARCHAR(200) NOT NULL,
  "daAn" BOOLEAN NOT NULL DEFAULT false,
  "anLuc" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_binhluanlive" PRIMARY KEY ("idBinhLuan"),
  CONSTRAINT "ck_binhluanlive_noidung" CHECK (length(btrim("noiDung")) > 0),
  CONSTRAINT "BinhLuanLive_idPhien_fkey" FOREIGN KEY ("idPhien")
    REFERENCES "PhienLive" ("idPhien") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "BinhLuanLive_idNguoiDung_fkey" FOREIGN KEY ("idNguoiDung")
    REFERENCES "NguoiDung" ("idNguoiDung") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE INDEX "ix_binhluanlive_phien" ON "BinhLuanLive" ("idPhien", "idBinhLuan");
