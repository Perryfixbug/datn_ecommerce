-- Lượt xem sản phẩm của người mua cho gợi ý C-013.
CREATE TABLE "LuotXemSanPham" (
  "idNguoiMua" BIGINT NOT NULL,
  "idSanPham" BIGINT NOT NULL,
  "soLan" INTEGER NOT NULL DEFAULT 1,
  "xemLanDau" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "xemLanCuoi" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_luotxemsanpham" PRIMARY KEY ("idNguoiMua", "idSanPham"),
  CONSTRAINT "ck_luotxem_solan" CHECK ("soLan" > 0)
);
CREATE INDEX "ix_luotxem_sanpham" ON "LuotXemSanPham"("idSanPham");
CREATE INDEX "ix_luotxem_thoigian" ON "LuotXemSanPham"("xemLanCuoi");
ALTER TABLE "LuotXemSanPham" ADD CONSTRAINT "LuotXemSanPham_idNguoiMua_fkey"
  FOREIGN KEY ("idNguoiMua") REFERENCES "NguoiMua"("idNguoiMua") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "LuotXemSanPham" ADD CONSTRAINT "LuotXemSanPham_idSanPham_fkey"
  FOREIGN KEY ("idSanPham") REFERENCES "SanPham"("idSanPham") ON DELETE CASCADE ON UPDATE NO ACTION;
