-- Tri thức chatbot C-054: đoạn văn bản sản phẩm/chính sách và vector embedding (mảng real).
CREATE TABLE "KienThucChatbot" (
  "khoa" VARCHAR(80) NOT NULL,
  "loai" VARCHAR(30) NOT NULL,
  "idSanPham" BIGINT,
  "noiDung" TEXT NOT NULL,
  "bam" CHAR(64) NOT NULL,
  "vector" REAL[] NOT NULL,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_kienthucchatbot" PRIMARY KEY ("khoa"),
  CONSTRAINT "ck_kienthuc_loai" CHECK ("loai" IN ('SanPham', 'ChinhSach'))
);
CREATE INDEX "ix_kienthuc_loai" ON "KienThucChatbot"("loai");
