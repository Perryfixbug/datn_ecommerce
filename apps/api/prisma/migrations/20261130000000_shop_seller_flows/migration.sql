-- Luồng người mua/người bán: checkout, đơn shop, hoàn hàng, voucher, đánh giá,
-- nhắn tin, thông báo, hồ sơ hỗ trợ và video ngắn (R-03, R-12–R-23).
-- Thay đổi phá hủy: bỏ unique toàn sàn uq_voucher_code (R-21); DanhGia.anh đổi
-- TEXT sang TEXT[] (giữ giá trị cũ thành phần tử đầu). DanhGia giữ khóa theo biến
-- thể (idDonHang, idCuaHang, idBienThe) và FK tới ChiTietDonHang (R-25).
BEGIN;

-- ---------- Gian hàng: mã tỉnh cho bộ lọc provinceCode (R-02) ----------
-- tinh là chuỗi tự do nên không suy được mã trong SQL; ứng dụng ghi maTinh khi
-- người bán gửi/cập nhật địa chỉ theo danh mục 34 tỉnh.
ALTER TABLE "CuaHang"
  ADD COLUMN "maTinh" VARCHAR(2),
  ADD CONSTRAINT "ck_cuahang_matinh" CHECK ("maTinh" IS NULL OR "maTinh" ~ '^[0-9]{2}$');
CREATE INDEX "ix_cuahang_matinh_tt" ON "CuaHang"("maTinh", "trangThai");

-- ---------- Checkout: báo giá 15 phút và khóa chống đặt trùng 24 giờ (R-16, R-21) ----------
CREATE TABLE "PhienThanhToan" (
  "idPhien" VARCHAR(64) NOT NULL,
  "idNguoiMua" BIGINT NOT NULL,
  "nguon" VARCHAR(30) NOT NULL,
  "dongNguon" JSONB NOT NULL,
  "idDiaChi" BIGINT,
  "voucherTheoCuaHang" JSONB NOT NULL DEFAULT '{}',
  "baoGia" JSONB NOT NULL,
  "hetHanLuc" TIMESTAMPTZ(3) NOT NULL,
  "idDonHang" BIGINT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_phienthanhtoan" PRIMARY KEY ("idPhien"),
  CONSTRAINT "PhienThanhToan_idNguoiMua_fkey" FOREIGN KEY ("idNguoiMua") REFERENCES "NguoiMua"("idNguoiMua") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "PhienThanhToan_idDiaChi_fkey" FOREIGN KEY ("idDiaChi") REFERENCES "DiaChi"("idDiaChi") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "PhienThanhToan_idDonHang_fkey" FOREIGN KEY ("idDonHang") REFERENCES "DonHang"("idDonHang") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "ck_ptt_nguon" CHECK ("nguon" IN ('GioHang', 'MuaNgay')),
  CONSTRAINT "ck_ptt_dongnguon" CHECK (jsonb_typeof("dongNguon") = 'array'),
  CONSTRAINT "ck_ptt_voucher" CHECK (jsonb_typeof("voucherTheoCuaHang") = 'object'),
  CONSTRAINT "ck_ptt_baogia" CHECK (jsonb_typeof("baoGia") = 'object')
);
CREATE INDEX "ix_ptt_nguoimua" ON "PhienThanhToan"("idNguoiMua", "createdAt");
CREATE INDEX "ix_ptt_hethan" ON "PhienThanhToan"("hetHanLuc");
CREATE UNIQUE INDEX "uq_phienthanhtoan_iddonhang" ON "PhienThanhToan"("idDonHang");

CREATE TABLE "KhoaChongTrung" (
  "idNguoiMua" BIGINT NOT NULL,
  "khoa" VARCHAR(128) NOT NULL,
  "bamYeuCau" CHAR(64) NOT NULL,
  "trangThai" VARCHAR(30) NOT NULL DEFAULT 'DangXuLy',
  "maHttp" INTEGER,
  "phanHoi" JSONB,
  "idDonHang" BIGINT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hetHanLuc" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "pk_khoachongtrung" PRIMARY KEY ("idNguoiMua", "khoa"),
  CONSTRAINT "KhoaChongTrung_idNguoiMua_fkey" FOREIGN KEY ("idNguoiMua") REFERENCES "NguoiMua"("idNguoiMua") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "KhoaChongTrung_idDonHang_fkey" FOREIGN KEY ("idDonHang") REFERENCES "DonHang"("idDonHang") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "ck_kct_trangthai" CHECK ("trangThai" IN ('DangXuLy', 'HoanTat')),
  CONSTRAINT "ck_kct_hoantat" CHECK ("trangThai" = 'DangXuLy' OR ("maHttp" IS NOT NULL AND "phanHoi" IS NOT NULL))
);
CREATE INDEX "ix_kct_hethan" ON "KhoaChongTrung"("hetHanLuc");

-- ---------- Đơn shop: ghi chú, mốc xác nhận/bàn giao, mã vận đơn, bên hủy (R-03, R-12, R-13) ----------
-- Mốc sẵn có: thoiGianGiao = deliveredAt, hanNhanHang = autoCompleteAt,
-- thoiGianNhan/nguoiXacNhanNhan = receivedAt/receiptConfirmedBy,
-- thoiGianHuy/lyDoHuy = hủy; DonHang.hanThanhToan = paymentExpiresAt.
ALTER TABLE "DonHangRieng"
  ADD COLUMN "ghiChu" VARCHAR(500),
  ADD COLUMN "maVanDon" VARCHAR(50),
  ADD COLUMN "thoiGianXacNhan" TIMESTAMPTZ(3),
  ADD COLUMN "thoiGianBanGiao" TIMESTAMPTZ(3),
  ADD COLUMN "nguoiHuy" VARCHAR(30),
  ADD CONSTRAINT "ck_dhr_nguoihuy" CHECK (
    "nguoiHuy" IS NULL OR "nguoiHuy" IN ('NguoiMua', 'NguoiBan', 'HeThong', 'NhanVienSan')
  );

CREATE TABLE "SuKienDonHang" (
  "idSuKien" BIGINT NOT NULL,
  "idDonHang" BIGINT NOT NULL,
  "idCuaHang" BIGINT NOT NULL,
  "loai" VARCHAR(30) NOT NULL,
  "benThucHien" VARCHAR(30) NOT NULL,
  "moTa" VARCHAR(1000),
  "nguoiMuaXem" BOOLEAN NOT NULL DEFAULT true,
  "nguoiBanXem" BOOLEAN NOT NULL DEFAULT true,
  "thoiGian" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "pk_sukiendonhang" PRIMARY KEY ("idSuKien"),
  CONSTRAINT "SuKienDonHang_idDonHang_idCuaHang_fkey" FOREIGN KEY ("idDonHang", "idCuaHang") REFERENCES "DonHangRieng"("idDonHang", "idCuaHang") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "ck_skdh_loai" CHECK ("loai" IN (
    'DatHang', 'ThanhToan', 'XacNhan', 'TuChoi', 'Huy', 'GiaoVanChuyen', 'DaGiao', 'DaNhan',
    'YeuCauHoan', 'ChapNhanHoan', 'GuiHangTra', 'NhanHangTra', 'HuyHoan', 'TuChoiHoan', 'PhanQuyet', 'HoanTien'
  )),
  CONSTRAINT "ck_skdh_ben" CHECK ("benThucHien" IN ('NguoiMua', 'NguoiBan', 'HeThong', 'NhanVienSan'))
);
CREATE INDEX "ix_skdh_don_time" ON "SuKienDonHang"("idDonHang", "idCuaHang", "thoiGian");

-- ---------- Hoàn hàng theo trạng thái R-24 (thay R-19) ----------
-- Người bán không kháng cáo: chấp nhận → ChoGuiTra, hoặc từ chối (lyDoTuChoi,
-- thoiGianTuChoi, bằng chứng nguon = TuChoi) → DangTranhChap cho sàn phân xử trước
-- khi gửi hàng. Không có tranh chấp sau khi nhận hàng trả.
ALTER TABLE "HoanHang" DROP CONSTRAINT "ck_hoanhang_trangthai";
ALTER TABLE "HoanHang"
  ADD COLUMN "benChiuPhiGuiTra" VARCHAR(30),
  ADD COLUMN "thoiGianChapNhan" TIMESTAMPTZ(3),
  ADD COLUMN "hanGuiTra" TIMESTAMPTZ(3),
  ADD COLUMN "thoiGianGuiTra" TIMESTAMPTZ(3),
  ADD COLUMN "maVanDonTra" VARCHAR(50),
  ADD COLUMN "thoiGianNhanTra" TIMESTAMPTZ(3),
  ADD COLUMN "thoiGianTuChoi" TIMESTAMPTZ(3),
  ALTER COLUMN "lyDoTuChoi" TYPE VARCHAR(1000);

-- DaChapNhan cũ tương ứng ChoGuiTra; HoanTat do người bán thắng là TuChoi.
UPDATE "HoanHang"
SET "trangThai" = 'ChoGuiTra',
    "thoiGianChapNhan" = "thoiGianPhanHoi" AT TIME ZONE 'UTC',
    "hanGuiTra" = ("thoiGianPhanHoi" AT TIME ZONE 'UTC') + INTERVAL '7 days'
WHERE "trangThai" = 'DaChapNhan';
UPDATE "HoanHang" SET "trangThai" = 'TuChoi'
WHERE "trangThai" = 'HoanTat' AND "ketQua" = 'NguoiBanThang';

ALTER TABLE "HoanHang"
  ADD CONSTRAINT "ck_hoanhang_trangthai" CHECK ("trangThai" IN (
    'ChoNguoiBan', 'ChoGuiTra', 'DangGuiTra', 'DangTranhChap', 'HoanTat', 'TuChoi', 'DaHuy'
  )),
  ADD CONSTRAINT "ck_hoanhang_benchiuphi" CHECK (
    "benChiuPhiGuiTra" IS NULL OR "benChiuPhiGuiTra" IN ('NguoiBan', 'NguoiMua')
  ),
  ADD CONSTRAINT "ck_hoanhang_tuchoi" CHECK ("thoiGianTuChoi" IS NULL OR "lyDoTuChoi" IS NOT NULL);
CREATE INDEX "ix_hoanhang_tt_hangui" ON "HoanHang"("trangThai", "hanGuiTra");
CREATE INDEX "ix_hoanhang_shop_gui" ON "HoanHang"("idCuaHang", "thoiGianGui");

-- ---------- Bằng chứng hồ sơ: khiếu nại, báo cáo, hoàn hàng/tranh chấp (R-05, R-14, R-19) ----------
-- Giới hạn 6 URL cho cả hồ sơ do ứng dụng kiểm tra trong giao dịch; DB chặn mỗi lần gửi.
-- bangChung TEXT cũ của KhieuNai/BaoCao/HoanHang giữ nguyên cho dữ liệu trước migration.
ALTER TABLE "KhieuNai" ADD COLUMN "idCuaHang" BIGINT;
ALTER TABLE "KhieuNai" ADD CONSTRAINT "KhieuNai_idDonHang_idCuaHang_fkey" FOREIGN KEY ("idDonHang", "idCuaHang") REFERENCES "DonHangRieng"("idDonHang", "idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "KhieuNai" ADD CONSTRAINT "ck_khieunai_cuahang" CHECK ("idCuaHang" IS NULL OR "idDonHang" IS NOT NULL);
CREATE INDEX "ix_khieunai_donhangrieng" ON "KhieuNai"("idDonHang", "idCuaHang");

-- C-055: mỗi người mua tối đa một báo cáo ChoXuLy cho cùng sản phẩm.
CREATE UNIQUE INDEX "uq_baocao_nguoimua_sanpham_mo" ON "BaoCao"("idNguoiMua", "idSanPham") WHERE "trangThai" = 'ChoXuLy';

CREATE TABLE "BangChungHoSo" (
  "idBangChung" BIGINT NOT NULL,
  "idKhieuNai" BIGINT,
  "idBaoCao" BIGINT,
  "idDonHang" BIGINT,
  "idCuaHang" BIGINT,
  "idNguoiGui" BIGINT NOT NULL,
  "benGui" VARCHAR(30) NOT NULL,
  "nguon" VARCHAR(30) NOT NULL DEFAULT 'BoSung',
  "ghiChu" TEXT,
  "urls" TEXT[] NOT NULL DEFAULT '{}',
  "thoiGianGui" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_bangchunghoso" PRIMARY KEY ("idBangChung"),
  CONSTRAINT "BangChungHoSo_idKhieuNai_fkey" FOREIGN KEY ("idKhieuNai") REFERENCES "KhieuNai"("idKhieuNai") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "BangChungHoSo_idBaoCao_fkey" FOREIGN KEY ("idBaoCao") REFERENCES "BaoCao"("idBaoCao") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "BangChungHoSo_idDonHang_idCuaHang_fkey" FOREIGN KEY ("idDonHang", "idCuaHang") REFERENCES "HoanHang"("idDonHang", "idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "BangChungHoSo_idNguoiGui_fkey" FOREIGN KEY ("idNguoiGui") REFERENCES "NguoiDung"("idNguoiDung") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "ck_bchs_loaitru" CHECK (
    ("idKhieuNai" IS NOT NULL AND "idBaoCao" IS NULL AND "idDonHang" IS NULL AND "idCuaHang" IS NULL)
    OR ("idKhieuNai" IS NULL AND "idBaoCao" IS NOT NULL AND "idDonHang" IS NULL AND "idCuaHang" IS NULL)
    OR ("idKhieuNai" IS NULL AND "idBaoCao" IS NULL AND "idDonHang" IS NOT NULL AND "idCuaHang" IS NOT NULL)
  ),
  CONSTRAINT "ck_bchs_bengui" CHECK ("benGui" IN ('NguoiMua', 'CuaHang', 'NhanVien')),
  CONSTRAINT "ck_bchs_nguon" CHECK ("nguon" IN ('TaoHoSo', 'TuChoi', 'BoSung')),
  CONSTRAINT "ck_bchs_urls" CHECK (cardinality("urls") <= 6),
  CONSTRAINT "ck_bchs_noidung" CHECK ("ghiChu" IS NOT NULL OR cardinality("urls") > 0)
);
CREATE INDEX "ix_bchs_khieunai" ON "BangChungHoSo"("idKhieuNai", "thoiGianGui");
CREATE INDEX "ix_bchs_baocao" ON "BangChungHoSo"("idBaoCao", "thoiGianGui");
CREATE INDEX "ix_bchs_hoanhang" ON "BangChungHoSo"("idDonHang", "idCuaHang", "thoiGianGui");

-- ---------- Voucher: mã duy nhất theo gian hàng, kết thúc sớm, một lượt mỗi người mua (R-16, R-21) ----------
-- Phá hủy: bỏ unique toàn sàn; uq_voucher_idcuahang (idCuaHang, code) giữ nguyên.
DROP INDEX "uq_voucher_code";
ALTER TABLE "Voucher" ADD COLUMN "thoiGianKetThucSom" TIMESTAMPTZ(3);

CREATE TABLE "LuotDungVoucher" (
  "idVoucher" BIGINT NOT NULL,
  "idCuaHang" BIGINT NOT NULL,
  "idNguoiMua" BIGINT NOT NULL,
  "idDonHang" BIGINT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_luotdungvoucher" PRIMARY KEY ("idVoucher", "idNguoiMua"),
  CONSTRAINT "LuotDungVoucher_idVoucher_idCuaHang_fkey" FOREIGN KEY ("idVoucher", "idCuaHang") REFERENCES "Voucher"("idVoucher", "idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "LuotDungVoucher_idNguoiMua_fkey" FOREIGN KEY ("idNguoiMua") REFERENCES "NguoiMua"("idNguoiMua") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "LuotDungVoucher_idDonHang_idCuaHang_fkey" FOREIGN KEY ("idDonHang", "idCuaHang") REFERENCES "DonHangRieng"("idDonHang", "idCuaHang") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE UNIQUE INDEX "uq_luotdungvoucher_donhang" ON "LuotDungVoucher"("idDonHang", "idCuaHang");

-- Ghi nhận lượt đã dùng từ đơn shop có voucher và đơn chính chưa thất bại/hủy.
INSERT INTO "LuotDungVoucher" ("idVoucher", "idCuaHang", "idNguoiMua", "idDonHang", "createdAt")
SELECT DISTINCT ON (dhr."idVoucher", dh."idNguoiMua")
  dhr."idVoucher", dhr."idCuaHang", dh."idNguoiMua", dhr."idDonHang", dhr."createdAt" AT TIME ZONE 'UTC'
FROM "DonHangRieng" AS dhr
JOIN "DonHang" AS dh ON dh."idDonHang" = dhr."idDonHang"
WHERE dhr."idVoucher" IS NOT NULL AND dh."trangThai" NOT IN ('ThatBai', 'Huy')
ORDER BY dhr."idVoucher", dh."idNguoiMua", dhr."createdAt", dhr."idDonHang";

-- ---------- Đánh giá theo biến thể và đánh giá cửa hàng (R-18, R-25) ----------
-- Giữ khóa chính và FK theo dòng biến thể của đơn shop; danh sách công khai gộp
-- theo sản phẩm qua BienThe.idSanPham.
ALTER TABLE "DanhGia"
  ALTER COLUMN "anh" DROP DEFAULT,
  ALTER COLUMN "anh" TYPE TEXT[] USING (CASE WHEN "anh" IS NULL THEN '{}'::TEXT[] ELSE ARRAY["anh"] END),
  ALTER COLUMN "anh" SET DEFAULT '{}',
  ALTER COLUMN "anh" SET NOT NULL;
ALTER TABLE "DanhGia"
  ADD CONSTRAINT "ck_danhgia_anh" CHECK (cardinality("anh") <= 6),
  ADD CONSTRAINT "ck_danhgia_phanhoi" CHECK (("phanHoiShop" IS NULL) = ("thoiGianPhanHoi" IS NULL));
CREATE INDEX "ix_danhgia_bienthe_time" ON "DanhGia"("idBienThe", "thoiGianDanhGia");
CREATE INDEX "ix_danhgia_shop_time" ON "DanhGia"("idCuaHang", "thoiGianDanhGia");

CREATE TABLE "DanhGiaCuaHang" (
  "idDonHang" BIGINT NOT NULL,
  "idCuaHang" BIGINT NOT NULL,
  "soSao" INTEGER NOT NULL,
  "noiDung" TEXT NOT NULL,
  "anh" TEXT[] NOT NULL DEFAULT '{}',
  "thoiGianDanhGia" TIMESTAMPTZ(3) NOT NULL,
  "phanHoiShop" TEXT,
  "thoiGianPhanHoi" TIMESTAMPTZ(3),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_danhgiacuahang" PRIMARY KEY ("idDonHang", "idCuaHang"),
  CONSTRAINT "DanhGiaCuaHang_idDonHang_idCuaHang_fkey" FOREIGN KEY ("idDonHang", "idCuaHang") REFERENCES "DonHangRieng"("idDonHang", "idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "ck_dgch_sosao" CHECK ("soSao" BETWEEN 1 AND 5),
  CONSTRAINT "ck_dgch_anh" CHECK (cardinality("anh") <= 6),
  CONSTRAINT "ck_dgch_phanhoi" CHECK (("phanHoiShop" IS NULL) = ("thoiGianPhanHoi" IS NULL))
);
CREATE INDEX "ix_dgch_shop_time" ON "DanhGiaCuaHang"("idCuaHang", "thoiGianDanhGia");

-- ---------- Nhắn tin: tin tự động và trả lời tự động theo gian hàng (R-02, R-18, R-23) ----------
ALTER TABLE "TinNhan"
  ADD COLUMN "tuDong" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "ck_tinnhan_tudong" CHECK (NOT "tuDong" OR "benGui" = 'CuaHang');
ALTER TABLE "CuocTroChuyen" ADD COLUMN "thoiGianTuDongCuoi" TIMESTAMPTZ(3);

CREATE TABLE "CauHinhTraLoiTuDong" (
  "idCuaHang" BIGINT NOT NULL,
  "batTuDong" BOOLEAN NOT NULL DEFAULT false,
  "noiDung" VARCHAR(1000),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_cauhinhtraloitudong" PRIMARY KEY ("idCuaHang"),
  CONSTRAINT "CauHinhTraLoiTuDong_idCuaHang_fkey" FOREIGN KEY ("idCuaHang") REFERENCES "CuaHang"("idCuaHang") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "ck_chtltd_noidung" CHECK (NOT "batTuDong" OR "noiDung" IS NOT NULL)
);

-- ---------- Thông báo: gian hàng liên quan và loại đích điều hướng (R-06) ----------
ALTER TABLE "ThongBao"
  ALTER COLUMN "doiTuongLienQuan" TYPE VARCHAR(80),
  ADD COLUMN "loaiDoiTuong" VARCHAR(30),
  ADD COLUMN "idCuaHang" BIGINT,
  ADD CONSTRAINT "ThongBao_idCuaHang_fkey" FOREIGN KEY ("idCuaHang") REFERENCES "CuaHang"("idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION,
  ADD CONSTRAINT "ck_thongbao_loaidoituong" CHECK (
    "loaiDoiTuong" IS NULL OR "loaiDoiTuong" IN ('order', 'return', 'review', 'conversation', 'case', 'wallet', 'product', 'store')
  );
CREATE INDEX "ix_thongbao_user_shop" ON "ThongBao"("idNguoiDung", "idCuaHang", "thoiGianGui");

-- ---------- Video ngắn (R-10, R-18, R-23): xóa cứng kéo theo liên kết sản phẩm ----------
CREATE TABLE "VideoNgan" (
  "idVideo" BIGINT NOT NULL,
  "idCuaHang" BIGINT NOT NULL,
  "tieuDe" VARCHAR(150) NOT NULL,
  "moTa" VARCHAR(2000),
  "videoUrl" VARCHAR(255) NOT NULL,
  "anhBia" VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_videongan" PRIMARY KEY ("idVideo"),
  CONSTRAINT "VideoNgan_idCuaHang_fkey" FOREIGN KEY ("idCuaHang") REFERENCES "CuaHang"("idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE UNIQUE INDEX "uq_videongan_idvideo" ON "VideoNgan"("idVideo", "idCuaHang");
CREATE INDEX "ix_videongan_shop_time" ON "VideoNgan"("idCuaHang", "createdAt");

CREATE TABLE "SanPhamVideo" (
  "idVideo" BIGINT NOT NULL,
  "idSanPham" BIGINT NOT NULL,
  "idCuaHang" BIGINT NOT NULL,
  "thuTu" SMALLINT NOT NULL,
  CONSTRAINT "pk_sanphamvideo" PRIMARY KEY ("idVideo", "idSanPham"),
  CONSTRAINT "SanPhamVideo_idVideo_idCuaHang_fkey" FOREIGN KEY ("idVideo", "idCuaHang") REFERENCES "VideoNgan"("idVideo", "idCuaHang") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "SanPhamVideo_idSanPham_idCuaHang_fkey" FOREIGN KEY ("idSanPham", "idCuaHang") REFERENCES "SanPham"("idSanPham", "idCuaHang") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "ck_spv_thutu" CHECK ("thuTu" BETWEEN 0 AND 5)
);
CREATE UNIQUE INDEX "uq_sanphamvideo_thutu" ON "SanPhamVideo"("idVideo", "thuTu");
CREATE INDEX "ix_spv_sanpham" ON "SanPhamVideo"("idSanPham");

COMMIT;
