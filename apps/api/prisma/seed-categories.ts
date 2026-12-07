// Cây danh mục sàn: cấp cha là phòng, cấp con là loại sản phẩm. Dùng chung cho
// seed (DB local mới) và script chuyển danh mục (DB đã có dữ liệu), để sản phẩm
// demo nằm cùng cây với sản phẩm Amazon (scripts/amazon-category-by-asin.json).

export type CategoryPath = readonly [room: string, type: string]

type CategoryDb = {
  danhMuc: {
    findFirst(args: {
      where: { idDanhMucCha: bigint | null; tenDanhMuc: string }
    }): Promise<{ idDanhMuc: bigint } | null>
    create(args: {
      data: {
        idDanhMuc: bigint
        idDanhMucCha: bigint | null
        idNhanVien: bigint
        tenDanhMuc: string
      }
    }): Promise<{ idDanhMuc: bigint }>
  }
}

/** ID cố định khi seed tạo mới; DB đã có danh mục cùng tên thì dùng lại. */
const SEED_CATEGORY_IDS: Record<string, bigint> = {
  "Phòng khách": 900000000111n,
  "Phòng ngủ": 900000000112n,
  "Phòng ăn": 900000000113n,
  "Phòng làm việc": 900000000114n,
  "Phòng khách > Sofa": 900000000121n,
  "Phòng khách > Ghế thư giãn": 900000000122n,
  "Phòng khách > Bàn trà": 900000000123n,
  "Phòng khách > Bàn góc": 900000000124n,
  "Phòng khách > Ghế đôn": 900000000125n,
  "Phòng khách > Kệ tivi & giá loa": 900000000126n,
  "Phòng khách > Đèn & thảm": 900000000127n,
  "Phòng ngủ > Tủ đầu giường": 900000000131n,
  "Phòng ăn > Bàn ăn": 900000000141n,
  "Phòng ăn > Ghế ăn": 900000000142n,
  "Phòng làm việc > Kệ sách": 900000000151n,
}

/** Danh mục của sản phẩm demo theo mã sản phẩm (seed.ts và seed-catalog.ts). */
export const SEED_PRODUCT_CATEGORY: Record<string, CategoryPath> = {
  DEMOBAN01: ["Phòng ăn", "Bàn ăn"],
  DEMOGHE01: ["Phòng khách", "Ghế thư giãn"],
  DMSOFAMAY: ["Phòng khách", "Sofa"],
  DMGHENEP: ["Phòng khách", "Ghế thư giãn"],
  DMBANTRASOI: ["Phòng khách", "Bàn trà"],
  DMDENSUONG: ["Phòng khách", "Đèn & thảm"],
  DMKETANG: ["Phòng làm việc", "Kệ sách"],
  DMTHAMVAN: ["Phòng khách", "Đèn & thảm"],
  DMGHEANCONG: ["Phòng ăn", "Ghế ăn"],
  DMTUTHAPMOC: ["Phòng khách", "Kệ tivi & giá loa"],
  DMSOFAGOCLUA: ["Phòng khách", "Sofa"],
  DMBANANTRON: ["Phòng ăn", "Bàn ăn"],
  DMGHEBANHOM: ["Phòng khách", "Ghế thư giãn"],
  DMDENBANNANG: ["Phòng khách", "Đèn & thảm"],
  DMKESACHTHEM: ["Phòng làm việc", "Kệ sách"],
  DMBANPHUNAU: ["Phòng khách", "Bàn góc"],
  DMGHEDONDEM: ["Phòng khách", "Ghế đôn"],
  DMTUDAUGIUONG: ["Phòng ngủ", "Tủ đầu giường"],
}

export function seedProductCategory(code: string): CategoryPath {
  const path = SEED_PRODUCT_CATEGORY[code]
  if (!path) throw new Error(`Chưa gán danh mục cho sản phẩm demo ${code}`)
  return path
}

/**
 * Tìm hoặc tạo [phòng, loại] theo tên trong cùng cha (khớp cách importer
 * Amazon tạo danh mục) và trả id danh mục con.
 */
export async function ensureCategoryPath(
  db: CategoryDb,
  staffId: bigint,
  path: CategoryPath
) {
  let parentId: bigint | null = null
  for (let depth = 0; depth < path.length; depth++) {
    const name = path[depth]!
    const key = path.slice(0, depth + 1).join(" > ")
    const existing = await db.danhMuc.findFirst({
      where: { idDanhMucCha: parentId, tenDanhMuc: name },
    })
    if (existing) {
      parentId = existing.idDanhMuc
      continue
    }
    const id = SEED_CATEGORY_IDS[key]
    if (!id) throw new Error(`Chưa có ID seed cho danh mục ${key}`)
    const created: { idDanhMuc: bigint } = await db.danhMuc.create({
      data: {
        idDanhMuc: id,
        idDanhMucCha: parentId,
        idNhanVien: staffId,
        tenDanhMuc: name,
      },
    })
    parentId = created.idDanhMuc
  }
  return parentId!
}
