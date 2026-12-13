// Xóa dữ liệu demo do `import:amazon` tạo để import lại từ đầu: sản phẩm có
// amazonAsin, người mua mô phỏng (amazonReviewerId), đơn/đánh giá mô phỏng của
// họ, cửa hàng seed SEEDnnn không còn dữ liệu thật và danh mục rỗng của importer.
// Giữ AmazonImportRun (nhật ký) và tài khoản người bán seed (import lại dùng lại).
// Mặc định chỉ chạy thử (in số dòng theo bảng); xóa thật khi
// AMAZON_RESET_CONFIRM=delete-amazon-data. Không đụng dữ liệu thật: còn dữ liệu
// thật tham chiếu dữ liệu Amazon thì từ chối (xem amazon-reset-plan.ts).
import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"
import { fileURLToPath } from "node:url"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/prisma/client.js"
import { stableId } from "./amazon-import-values.js"
import {
  decideReset,
  nonZero,
  parseResetEnv,
  type ResetCounts,
  type ResetPlan,
} from "./amazon-reset-plan.js"

const envPath = fileURLToPath(new URL("../.env", import.meta.url))
if (existsSync(envPath)) loadEnvFile(envPath)
const dbUrl = process.env.DATABASE_URL
if (!dbUrl) throw new Error("DATABASE_URL chưa được cấu hình")
const mode = parseResetEnv(process.env)

// Lô nhỏ để chạy được trên RDS db.t4g.micro; mỗi lô một transaction.
const BATCH_SIZE = 1000
// Nhân viên hệ thống do importer tạo; danh mục sàn của importer gắn với id này.
const STAFF_ID = stableId("amazon-import-staff-v1")

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: dbUrl }),
})

// Các tập dữ liệu Amazon dạng subquery SQL (chuỗi hằng, không chứa đầu vào).
const AP = `SELECT "idSanPham" FROM "SanPham" WHERE "amazonAsin" IS NOT NULL`
const AV = `SELECT "idBienThe" FROM "BienThe" WHERE "idSanPham" IN (${AP})`
const AU = `SELECT "idNguoiDung" FROM "NguoiDung" WHERE "amazonReviewerId" IS NOT NULL`
const AO = `SELECT "idDonHang" FROM "DonHang" WHERE "idNguoiMua" IN (${AU})`
const SS = `SELECT "idCuaHang" FROM "CuaHang" WHERE "maShop" ~ '^SEED[0-9]{3,}$'`
// Cửa hàng seed có dữ liệu thật (sản phẩm không phải Amazon, voucher, đơn thật,
// hội thoại, thông báo, video, yêu cầu đổi thông tin, live) thì giữ lại.
const BLOCKED_SEED = `SELECT c."idCuaHang" FROM "CuaHang" c WHERE c."idCuaHang" IN (${SS}) AND (
  EXISTS (SELECT 1 FROM "SanPham" s WHERE s."idCuaHang" = c."idCuaHang" AND s."amazonAsin" IS NULL)
  OR EXISTS (SELECT 1 FROM "Voucher" v WHERE v."idCuaHang" = c."idCuaHang")
  OR EXISTS (SELECT 1 FROM "DonHangRieng" r WHERE r."idCuaHang" = c."idCuaHang" AND r."idDonHang" NOT IN (${AO}))
  OR EXISTS (SELECT 1 FROM "CuocTroChuyen" t WHERE t."idCuaHang" = c."idCuaHang")
  OR EXISTS (SELECT 1 FROM "ThongBao" n WHERE n."idCuaHang" = c."idCuaHang")
  OR EXISTS (SELECT 1 FROM "VideoNgan" x WHERE x."idCuaHang" = c."idCuaHang")
  OR EXISTS (SELECT 1 FROM "YeuCauDoiCuaHang" y WHERE y."idCuaHang" = c."idCuaHang")
  OR EXISTS (SELECT 1 FROM "PhienLive" p WHERE p."idCuaHang" = c."idCuaHang"))`
const REMOVABLE_SEED = `SELECT "idCuaHang" FROM "CuaHang" WHERE "idCuaHang" IN (${SS}) AND "idCuaHang" NOT IN (${BLOCKED_SEED})`

async function count(sql: string) {
  const rows = await db.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int AS n FROM ${sql}`
  )
  return rows[0]?.n ?? 0
}

async function countAll(queries: Record<string, string>) {
  const counts: ResetCounts = {}
  for (const [label, sql] of Object.entries(queries))
    counts[label] = await count(sql)
  return counts
}

async function buildPlan(): Promise<ResetPlan> {
  return {
    deletions: await countAll({
      SanPham: `"SanPham" WHERE "amazonAsin" IS NOT NULL`,
      BienThe: `"BienThe" WHERE "idSanPham" IN (${AP})`,
      ChiTietDanhMuc: `"ChiTietDanhMuc" WHERE "idSanPham" IN (${AP})`,
      KienThucChatbot: `"KienThucChatbot" WHERE "idSanPham" IN (${AP})`,
      "DonHang (mô phỏng)": `"DonHang" WHERE "idDonHang" IN (${AO})`,
      DonHangRieng: `"DonHangRieng" WHERE "idDonHang" IN (${AO})`,
      ChiTietDonHang: `"ChiTietDonHang" WHERE "idDonHang" IN (${AO})`,
      DanhGia: `"DanhGia" WHERE "idDonHang" IN (${AO})`,
      SuKienDonHang: `"SuKienDonHang" WHERE "idDonHang" IN (${AO})`,
      "NguoiDung (người mua Amazon)": `"NguoiDung" WHERE "amazonReviewerId" IS NOT NULL`,
      NguoiMua: `"NguoiMua" WHERE "idNguoiMua" IN (${AU})`,
      "ChiTietGioHang (người mua Amazon)": `"ChiTietGioHang" WHERE "idNguoiMua" IN (${AU})`,
      "LuotXemSanPham (người mua Amazon)": `"LuotXemSanPham" WHERE "idNguoiMua" IN (${AU})`,
      DiaChi: `"DiaChi" WHERE "idNguoiMua" IN (${AU})`,
      PhienThanhToan: `"PhienThanhToan" WHERE "idNguoiMua" IN (${AU})`,
      KhoaChongTrung: `"KhoaChongTrung" WHERE "idNguoiMua" IN (${AU})`,
      ThongBao: `"ThongBao" WHERE "idNguoiDung" IN (${AU})`,
      RefreshToken: `"RefreshToken" WHERE "idNguoiDung" IN (${AU})`,
      ViDienTu: `"ViDienTu" WHERE "idNguoiDung" IN (${AU})`,
      "CuaHang seed (xóa được)": `(${REMOVABLE_SEED}) AS s`,
      "DanhMucShop của cửa hàng seed xóa được": `"DanhMucShop" WHERE "idCuaHang" IN (${REMOVABLE_SEED})`,
    }),
    native: await countAll({
      "ChiTietGioHang của người mua thật trên sản phẩm Amazon": `"ChiTietGioHang" WHERE "idBienThe" IN (${AV}) AND "idNguoiMua" NOT IN (${AU})`,
      "LuotXemSanPham của người mua thật trên sản phẩm Amazon": `"LuotXemSanPham" WHERE "idSanPham" IN (${AP}) AND "idNguoiMua" NOT IN (${AU})`,
      "BaoCao về sản phẩm Amazon hoặc của người mua Amazon": `"BaoCao" WHERE "idSanPham" IN (${AP}) OR "idNguoiMua" IN (${AU})`,
      "SanPhamVideo gắn sản phẩm Amazon": `"SanPhamVideo" WHERE "idSanPham" IN (${AP})`,
      "SanPhamLive gắn sản phẩm Amazon": `"SanPhamLive" WHERE "idSanPham" IN (${AP})`,
      "PhienLive ghim sản phẩm Amazon": `"PhienLive" WHERE "idSanPhamGhim" IN (${AP})`,
      "CuocTroChuyen của người mua Amazon": `"CuocTroChuyen" WHERE "idNguoiMua" IN (${AU})`,
      "CuaHang seed có dữ liệu thật (sẽ giữ lại)": `(${BLOCKED_SEED}) AS s`,
    }),
    blocking: await countAll({
      "ChiTietDonHang của đơn thật trên biến thể Amazon": `"ChiTietDonHang" WHERE "idBienThe" IN (${AV}) AND "idDonHang" NOT IN (${AO})`,
      "ChiTietDonHang ngoài Amazon trong đơn mô phỏng": `"ChiTietDonHang" WHERE "idDonHang" IN (${AO}) AND "idBienThe" NOT IN (${AV})`,
      "DanhGia Amazon ngoài đơn mô phỏng": `"DanhGia" WHERE "amazonReviewKey" IS NOT NULL AND "idDonHang" NOT IN (${AO})`,
      "HoanHang của đơn mô phỏng": `"HoanHang" WHERE "idDonHang" IN (${AO})`,
      "DanhGiaCuaHang của đơn mô phỏng": `"DanhGiaCuaHang" WHERE "idDonHang" IN (${AO})`,
      "GiaoDichVi liên quan người mua/đơn Amazon": `"GiaoDichVi" WHERE "idDonHang" IN (${AO}) OR "idNguoiDung" IN (${AU})`,
      "KhieuNai liên quan người mua/đơn Amazon": `"KhieuNai" WHERE "idDonHang" IN (${AO}) OR "idNguoiGui" IN (${AU})`,
      "BangChungHoSo do người mua Amazon gửi": `"BangChungHoSo" WHERE "idNguoiGui" IN (${AU})`,
      "LuotDungVoucher liên quan người mua/đơn Amazon": `"LuotDungVoucher" WHERE "idDonHang" IN (${AO}) OR "idNguoiMua" IN (${AU})`,
      "PhienThanhToan của người khác trỏ tới đơn mô phỏng": `"PhienThanhToan" WHERE "idDonHang" IN (${AO}) AND "idNguoiMua" NOT IN (${AU})`,
      "KhoaChongTrung của người khác trỏ tới đơn mô phỏng": `"KhoaChongTrung" WHERE "idDonHang" IN (${AO}) AND "idNguoiMua" NOT IN (${AU})`,
      "Người mua Amazon cũng là người bán": `"NguoiBan" WHERE "idNguoiBan" IN (${AU})`,
      "Người mua Amazon cũng là nhân viên": `"NhanVienSan" WHERE "idNhanVien" IN (${AU})`,
    }),
  }
}

function printCounts(title: string, counts: ResetCounts) {
  const rows = nonZero(counts)
  console.log(`\n${title}${rows.length ? "" : ": không có"}`)
  for (const [label, value] of rows) console.log(`  ${label}: ${value}`)
}

// Xóa theo lô: lấy tối đa BATCH_SIZE id còn lại rồi xóa trong một transaction,
// lặp tới khi hết. `select` phải trả cột `id`.
async function drain(
  label: string,
  select: string,
  remove: (ids: bigint[]) => Promise<unknown>
) {
  let total = 0
  for (;;) {
    const ids = (
      await db.$queryRawUnsafe<{ id: bigint }[]>(
        `${select} LIMIT ${BATCH_SIZE}`
      )
    ).map((row) => row.id)
    if (!ids.length) break
    await remove(ids)
    total += ids.length
    console.log(`[xóa] ${label}: ${total}`)
  }
  return total
}

// Dữ liệu thật đã được cho phép xử lý (AMAZON_RESET_ALLOW_NATIVE_REFS=true):
// bỏ liên kết tới sản phẩm/người mua Amazon; không xóa đơn hàng thật.
async function clearNativeRefs() {
  await drain(
    "BaoCao",
    `SELECT "idBaoCao" AS id FROM "BaoCao" WHERE "idSanPham" IN (${AP}) OR "idNguoiMua" IN (${AU})`,
    (ids) =>
      db.$transaction([
        db.lichSuXuLy.deleteMany({ where: { idBaoCao: { in: ids } } }),
        db.bangChungHoSo.deleteMany({ where: { idBaoCao: { in: ids } } }),
        db.baoCao.deleteMany({ where: { idBaoCao: { in: ids } } }),
      ])
  )
  const statements = [
    `DELETE FROM "SanPhamVideo" WHERE "idSanPham" IN (${AP})`,
    `DELETE FROM "SanPhamLive" WHERE "idSanPham" IN (${AP})`,
    `UPDATE "PhienLive" SET "idSanPhamGhim" = NULL WHERE "idSanPhamGhim" IN (${AP})`,
    `DELETE FROM "ChiTietGioHang" WHERE "idBienThe" IN (${AV})`,
    `DELETE FROM "TinNhan" WHERE "idNguoiMua" IN (${AU})`,
    `DELETE FROM "CuocTroChuyen" WHERE "idNguoiMua" IN (${AU})`,
  ]
  for (const sql of statements) {
    const changed = await db.$executeRawUnsafe(sql)
    console.log(`[xóa] ${sql.split(" WHERE ")[0]}: ${changed}`)
  }
}

async function deleteAmazonData() {
  if (mode.allowNativeRefs) await clearNativeRefs()
  await drain(
    "DonHang mô phỏng",
    `SELECT "idDonHang" AS id FROM "DonHang" WHERE "idNguoiMua" IN (${AU})`,
    (ids) =>
      db.$transaction([
        db.danhGia.deleteMany({ where: { idDonHang: { in: ids } } }),
        db.chiTietDonHang.deleteMany({ where: { idDonHang: { in: ids } } }),
        db.suKienDonHang.deleteMany({ where: { idDonHang: { in: ids } } }),
        db.phienThanhToan.deleteMany({ where: { idDonHang: { in: ids } } }),
        db.khoaChongTrung.deleteMany({ where: { idDonHang: { in: ids } } }),
        db.donHangRieng.deleteMany({ where: { idDonHang: { in: ids } } }),
        db.donHang.deleteMany({ where: { idDonHang: { in: ids } } }),
      ])
  )
  await drain(
    "Người mua Amazon",
    `SELECT "idNguoiDung" AS id FROM "NguoiDung" WHERE "amazonReviewerId" IS NOT NULL`,
    (ids) =>
      db.$transaction([
        db.phienThanhToan.deleteMany({ where: { idNguoiMua: { in: ids } } }),
        db.khoaChongTrung.deleteMany({ where: { idNguoiMua: { in: ids } } }),
        db.chiTietGioHang.deleteMany({ where: { idNguoiMua: { in: ids } } }),
        db.luotXemSanPham.deleteMany({ where: { idNguoiMua: { in: ids } } }),
        db.diaChi.deleteMany({ where: { idNguoiMua: { in: ids } } }),
        db.nguoiMua.deleteMany({ where: { idNguoiMua: { in: ids } } }),
        db.thongBao.deleteMany({ where: { idNguoiDung: { in: ids } } }),
        db.refreshToken.deleteMany({ where: { idNguoiDung: { in: ids } } }),
        db.viDienTu.deleteMany({ where: { idNguoiDung: { in: ids } } }),
        db.nguoiDung.deleteMany({ where: { idNguoiDung: { in: ids } } }),
      ])
  )
  await drain(
    "Sản phẩm Amazon",
    `SELECT "idSanPham" AS id FROM "SanPham" WHERE "amazonAsin" IS NOT NULL`,
    (ids) =>
      db.$transaction([
        db.kienThucChatbot.deleteMany({ where: { idSanPham: { in: ids } } }),
        db.chiTietGioHang.deleteMany({
          where: { bienThe: { idSanPham: { in: ids } } },
        }),
        db.luotXemSanPham.deleteMany({ where: { idSanPham: { in: ids } } }),
        db.chiTietDanhMuc.deleteMany({ where: { idSanPham: { in: ids } } }),
        db.bienThe.deleteMany({ where: { idSanPham: { in: ids } } }),
        db.sanPham.deleteMany({ where: { idSanPham: { in: ids } } }),
      ])
  )
  await drain(
    "Cửa hàng seed",
    `SELECT "idCuaHang" AS id FROM "CuaHang" WHERE "idCuaHang" IN (${REMOVABLE_SEED}) AND NOT EXISTS (SELECT 1 FROM "SanPham" s WHERE s."idCuaHang" = "CuaHang"."idCuaHang")`,
    (ids) =>
      db.$transaction([
        db.chiTietDanhMuc.deleteMany({ where: { idCuaHang: { in: ids } } }),
        db.danhMucShop.deleteMany({
          where: { idCuaHang: { in: ids }, idDanhMucShopCha: { not: null } },
        }),
        db.danhMucShop.deleteMany({ where: { idCuaHang: { in: ids } } }),
        db.cauHinhTraLoiTuDong.deleteMany({
          where: { idCuaHang: { in: ids } },
        }),
        db.cuaHang.deleteMany({ where: { idCuaHang: { in: ids } } }),
      ])
  )
  // Danh mục sàn của importer không còn sản phẩm, không còn danh mục con; lặp
  // để xóa dần từ lá lên gốc (như removeEmptyImportedCategories của importer).
  let categories = 0
  for (;;) {
    const { count: removed } = await db.danhMuc.deleteMany({
      where: {
        idNhanVien: STAFF_ID,
        danhSachSanPham: { none: {} },
        danhMucCon: { none: {} },
      },
    })
    if (removed === 0) break
    categories += removed
  }
  console.log(`[xóa] DanhMuc rỗng của importer: ${categories}`)
}

async function main() {
  console.log(
    `[reset] Chế độ: ${mode.confirmed ? "XÓA THẬT" : "chạy thử (không ghi)"}; dữ liệu thật tham chiếu: ${mode.allowNativeRefs ? "cho phép xử lý" : "từ chối"}`
  )
  const plan = await buildPlan()
  printCounts("Dữ liệu Amazon sẽ xóa", plan.deletions)
  console.log(
    "  DanhMuc rỗng của importer: tính sau khi xóa sản phẩm; AmazonImportRun và tài khoản người bán seed được giữ"
  )
  printCounts(
    mode.allowNativeRefs
      ? "Dữ liệu thật sẽ bị xử lý (xóa liên kết/bỏ ghim; cửa hàng seed có dữ liệu thật được giữ)"
      : "Dữ liệu thật tham chiếu dữ liệu Amazon",
    plan.native
  )
  printCounts("Dữ liệu thật chặn việc xóa", plan.blocking)
  const decision = decideReset(plan, mode)
  if (decision.action === "refuse") {
    console.error("\n[reset] Từ chối xóa:")
    for (const reason of decision.reasons) console.error(`  - ${reason}`)
    process.exitCode = 1
    return
  }
  if (decision.action === "dry-run") {
    console.log(
      "\n[reset] Chạy thử xong. Đặt AMAZON_RESET_CONFIRM=delete-amazon-data để xóa thật."
    )
    return
  }
  await deleteAmazonData()
  console.log("\n[reset] Hoàn tất. Số dòng còn lại:")
  printCounts("Dữ liệu Amazon còn lại", (await buildPlan()).deletions)
}

main()
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
