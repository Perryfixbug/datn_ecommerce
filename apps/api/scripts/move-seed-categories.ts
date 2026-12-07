// Chuyển sản phẩm demo (seed) sang cây danh mục theo phòng và xóa danh mục cũ
// không còn sản phẩm, cho DB đã có dữ liệu (local hoặc production). Chạy sau
// `import:amazon` để sản phẩm Amazon đã sang cây mới. Mặc định chỉ in kế hoạch;
// thêm `--apply` để ghi.
import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"
import { fileURLToPath } from "node:url"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/prisma/client.js"
import {
  SEED_PRODUCT_CATEGORY,
  ensureCategoryPath,
} from "../prisma/seed-categories.js"

const envPath = fileURLToPath(new URL("../.env", import.meta.url))
if (existsSync(envPath)) loadEnvFile(envPath)
const dbUrl = process.env.DATABASE_URL
if (!dbUrl) throw new Error("DATABASE_URL chưa được cấu hình")

const apply = process.argv.includes("--apply")
// Nhân viên seed tạo 7 danh mục gốc cũ (Bàn, Ghế, Tủ, Sofa, Đèn, Kệ, Thảm).
const SEED_STAFF_ID = 900000000001n

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: dbUrl }),
})

async function main() {
  const staff = await db.nhanVienSan.findUnique({
    where: { idNhanVien: SEED_STAFF_ID },
  })
  if (!staff) throw new Error("Không có nhân viên seed; DB chưa chạy seed")
  let moved = 0
  for (const [code, path] of Object.entries(SEED_PRODUCT_CATEGORY)) {
    const product = await db.sanPham.findUnique({
      where: { maSanPham: code },
      include: { danhMuc: true },
    })
    if (!product) continue
    console.log(
      `${code}: ${product.danhMuc.tenDanhMuc} → ${path.join(" > ")}${apply ? "" : " (chưa ghi)"}`
    )
    if (!apply) continue
    const idDanhMuc = await ensureCategoryPath(db, SEED_STAFF_ID, path)
    if (idDanhMuc !== product.idDanhMuc) {
      await db.sanPham.update({
        where: { idSanPham: product.idSanPham },
        data: { idDanhMuc },
      })
      moved++
    }
  }
  // Danh mục rỗng của seed (cây cũ) không còn sản phẩm, không còn danh mục con;
  // lặp để xóa dần từ lá lên gốc. Không đụng danh mục admin tạo thật.
  let removed = 0
  const empty = {
    idNhanVien: SEED_STAFF_ID,
    danhSachSanPham: { none: {} },
    danhMucCon: { none: {} },
  }
  if (apply) {
    for (;;) {
      const { count } = await db.danhMuc.deleteMany({ where: empty })
      if (count === 0) break
      removed += count
    }
  } else {
    const rows = await db.danhMuc.findMany({ where: empty })
    console.log(
      `Danh mục seed đang rỗng: ${rows.map((row) => row.tenDanhMuc).join(", ") || "không có"}`
    )
  }
  console.log(
    apply
      ? `Đã chuyển ${moved} sản phẩm, xóa ${removed} danh mục rỗng`
      : "Chạy lại với --apply để ghi"
  )
}

main()
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
