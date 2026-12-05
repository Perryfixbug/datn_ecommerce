import { Prisma } from "../generated/prisma/client.js"

// Bộ nhớ giả lập PrismaService cho kiểm thử checkout, đơn hàng và ví người mua.
// Chỉ hỗ trợ tập cú pháp các service này dùng: lọc bằng/khoảng/in/not, AND/OR,
// quan hệ một-một lồng nhau, select/include, orderBy, take, increment/decrement,
// khóa duy nhất (P2002) và rollback khi callback $transaction ném lỗi.

type Row = Record<string, unknown>
type Relation = { model: string; many: boolean; on: [string, string][] }

const pair: [string, string][] = [
  ["idDonHang", "idDonHang"],
  ["idCuaHang", "idCuaHang"],
]

const RELATIONS: Record<string, Record<string, Relation>> = {
  yeuCauDoiCuaHang: {
    cuaHang: {
      model: "cuaHang",
      many: false,
      on: [["idCuaHang", "idCuaHang"]],
    },
  },
  // Trang chi tiết gian hàng (admin) đọc chủ cửa hàng và tài khoản của họ.
  cuaHang: {
    nguoiBan: {
      model: "nguoiBan",
      many: false,
      on: [["idNguoiBan", "idNguoiBan"]],
    },
    // Chi tiết cửa hàng (người bán) kèm yêu cầu đổi thông tin gần nhất.
    danhSachYeuCauDoi: {
      model: "yeuCauDoiCuaHang",
      many: true,
      on: [["idCuaHang", "idCuaHang"]],
    },
  },
  donHang: {
    nguoiMua: {
      model: "nguoiMua",
      many: false,
      on: [["idNguoiMua", "idNguoiMua"]],
    },
    danhSachDonHangRieng: {
      model: "donHangRieng",
      many: true,
      on: [["idDonHang", "idDonHang"]],
    },
  },
  donHangRieng: {
    donHang: {
      model: "donHang",
      many: false,
      on: [["idDonHang", "idDonHang"]],
    },
    cuaHang: {
      model: "cuaHang",
      many: false,
      on: [["idCuaHang", "idCuaHang"]],
    },
    voucher: {
      model: "voucher",
      many: false,
      on: [
        ["idVoucher", "idVoucher"],
        ["idCuaHang", "idCuaHang"],
      ],
    },
    danhSachChiTietDonHang: { model: "chiTietDonHang", many: true, on: pair },
    danhSachSuKien: { model: "suKienDonHang", many: true, on: pair },
    hoanHang: { model: "hoanHang", many: false, on: pair },
    danhSachGiaoDichVi: { model: "giaoDichVi", many: true, on: pair },
  },
  nguoiMua: {
    nguoiDung: {
      model: "nguoiDung",
      many: false,
      on: [["idNguoiMua", "idNguoiDung"]],
    },
  },
  chiTietDonHang: {
    bienThe: {
      model: "bienThe",
      many: false,
      on: [["idBienThe", "idBienThe"]],
    },
  },
  chiTietGioHang: {
    bienThe: {
      model: "bienThe",
      many: false,
      on: [["idBienThe", "idBienThe"]],
    },
  },
  bienThe: {
    sanPham: {
      model: "sanPham",
      many: false,
      on: [["idSanPham", "idSanPham"]],
    },
  },
  sanPham: {
    cuaHang: {
      model: "cuaHang",
      many: false,
      on: [["idCuaHang", "idCuaHang"]],
    },
  },
  hoanHang: {
    tranhChap: { model: "tranhChap", many: false, on: pair },
    danhSachBangChung: { model: "bangChungHoSo", many: true, on: pair },
    donHangRieng: { model: "donHangRieng", many: false, on: pair },
  },
  tranhChap: {
    hoanHang: { model: "hoanHang", many: false, on: pair },
  },
  videoNgan: {
    cuaHang: {
      model: "cuaHang",
      many: false,
      on: [["idCuaHang", "idCuaHang"]],
    },
  },
  nguoiBan: {
    nguoiDung: {
      model: "nguoiDung",
      many: false,
      on: [["idNguoiBan", "idNguoiDung"]],
    },
  },
  nhanVienSan: {
    nguoiDung: {
      model: "nguoiDung",
      many: false,
      on: [["idNhanVien", "idNguoiDung"]],
    },
  },
  giaoDichVi: {
    donHang: {
      model: "donHang",
      many: false,
      on: [["idDonHang", "idDonHang"]],
    },
    donHangRieng: { model: "donHangRieng", many: false, on: pair },
  },
}

const UNIQUE: Record<string, string[][]> = {
  khoaChongTrung: [["idNguoiMua", "khoa"]],
  luotDungVoucher: [
    ["idVoucher", "idNguoiMua"],
    ["idDonHang", "idCuaHang"],
  ],
  chiTietGioHang: [["idNguoiMua", "idBienThe"]],
  viDienTu: [["idNguoiDung"]],
  hoanHang: [["idDonHang", "idCuaHang"]],
  tranhChap: [["idDonHang", "idCuaHang"]],
  donHangRieng: [["idDonHang", "idCuaHang"]],
  donHang: [["idDonHang"]],
  giaoDichVi: [["idDonHang", "idCuaHang", "loai"]],
  phienThanhToan: [["idPhien"]],
  nguoiBan: [["soCCCD"], ["maSoThue"]],
}

const DEFAULTS: Record<string, Row> = {
  donHang: {
    trangThai: "Cho",
    hanThanhToan: null,
    maDoiSoat: null,
    thoiGianThanhCong: null,
  },
  donHangRieng: {
    trangThaiDon: "ChoXacNhan",
    phiVanChuyen: "0",
    tyLeHoaHong: "0",
    idVoucher: null,
    ngayGiaoDuKien: null,
    thoiGianGiao: null,
    hanNhanHang: null,
    thoiGianNhan: null,
    nguoiXacNhanNhan: null,
    thoiGianHuy: null,
    lyDoHuy: null,
    trangThaiHoanTien: "Khong",
    soTienHoan: null,
    hanNhanHoan: null,
    ghiChu: null,
    maVanDon: null,
    thoiGianXacNhan: null,
    thoiGianBanGiao: null,
    nguoiHuy: null,
    version: 0,
  },
  chiTietDonHang: { giamGiaPhanBo: "0" },
  hoanHang: {
    moTa: null,
    bangChung: null,
    thoiGianPhanHoi: null,
    ketQua: null,
    lyDoTuChoi: null,
    cachXuLy: null,
    thoiGianHoanTat: null,
    benChiuPhiGuiTra: null,
    thoiGianChapNhan: null,
    hanGuiTra: null,
    thoiGianGuiTra: null,
    maVanDonTra: null,
    thoiGianNhanTra: null,
    thoiGianTuChoi: null,
  },
  suKienDonHang: { moTa: null, nguoiMuaXem: true, nguoiBanXem: true },
  giaoDichVi: {
    maGiaoDich: null,
    idDonHang: null,
    idCuaHang: null,
    ghiChu: null,
    thoiGianHoanTat: null,
  },
  viDienTu: { trangThai: "HoatDong", version: 0 },
  khoaChongTrung: {
    trangThai: "DangXuLy",
    maHttp: null,
    phanHoi: null,
    idDonHang: null,
  },
  phienThanhToan: { idDonHang: null, voucherTheoCuaHang: {} },
  bangChungHoSo: { ghiChu: null, nguon: "BoSung" },
  tranhChap: {
    maTranhChap: null,
    idNhanVien: null,
    trangThaiTranhChap: "ChoXuLy",
    ketQua: null,
    lyDoPhanQuyet: null,
    thoiDiemPhanXu: null,
  },
}

const NUMERIC = /^-?[0-9]+(\.[0-9]+)?$/

function comparable(value: unknown): Prisma.Decimal | number | string | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return value.getTime()
  if (typeof value === "bigint" || typeof value === "number")
    return new Prisma.Decimal(value.toString())
  if (typeof value === "string" && NUMERIC.test(value))
    return new Prisma.Decimal(value)
  if (value instanceof Prisma.Decimal) return value
  return String(value)
}

function compare(a: unknown, b: unknown) {
  const x = comparable(a)
  const y = comparable(b)
  if (x === null || y === null) return x === y ? 0 : Number.NaN
  if (x instanceof Prisma.Decimal && y instanceof Prisma.Decimal)
    return x.cmp(y)
  if (typeof x === "number" && typeof y === "number") return x - y
  return String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0
}

function isOperator(value: unknown) {
  return (
    typeof value === "object" &&
    value !== null &&
    !(value instanceof Date) &&
    !Array.isArray(value) &&
    Object.keys(value).some((key) =>
      [
        "equals",
        "in",
        "notIn",
        "lt",
        "lte",
        "gt",
        "gte",
        "not",
        "contains",
      ].includes(key)
    )
  )
}

function scalarMatches(actual: unknown, filter: unknown): boolean {
  if (!isOperator(filter)) {
    if (filter === null) return actual === null || actual === undefined
    if (typeof filter === "object" && !(filter instanceof Date)) return true
    return compare(actual, filter) === 0
  }
  const ops = filter as Record<string, unknown>
  for (const [op, value] of Object.entries(ops)) {
    if (op === "mode") continue
    if (op === "contains") {
      const fold = (text: unknown) =>
        ops.mode === "insensitive"
          ? String(text ?? "").toLowerCase()
          : String(text ?? "")
      if (actual == null || !fold(actual).includes(fold(value))) return false
      continue
    }
    const result = compare(actual, value)
    if (op === "equals" && !(value === null ? actual == null : result === 0))
      return false
    if (
      op === "in" &&
      !(value as unknown[]).some((item) => compare(actual, item) === 0)
    )
      return false
    if (
      op === "notIn" &&
      (value as unknown[]).some((item) => compare(actual, item) === 0)
    )
      return false
    if (op === "lt" && !(result < 0)) return false
    if (op === "lte" && !(result <= 0)) return false
    if (op === "gt" && !(result > 0)) return false
    if (op === "gte" && !(result >= 0)) return false
    if (op === "not" && scalarMatches(actual, value)) return false
  }
  return true
}

/**
 * Bản sao sâu để rollback. Không dùng structuredClone vì trong môi trường VM của Jest,
 * Date được sao chép thuộc realm khác nên `instanceof Date` sai và so sánh ngày hỏng.
 */
function snapshotOf<T>(value: T): T {
  if (value instanceof Date) return new Date(value.getTime()) as T
  if (Array.isArray(value)) return value.map(snapshotOf) as T
  if (
    typeof value === "object" &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  )
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, snapshotOf(item)])
    ) as T
  return value
}

export class FakeDb {
  tables: Record<string, Row[]> = {}
  /** Ghi đè một thao tác, ví dụ "bienThe.updateMany", để giả lập ghi đồng thời. */
  hooks: Record<string, (args: Row) => unknown> = {}

  constructor(seed: Record<string, Row[]> = {}) {
    for (const [name, rows] of Object.entries(seed)) this.tables[name] = rows
  }

  table(name: string) {
    this.tables[name] ??= []
    return this.tables[name]
  }

  private related(model: string, row: Row, relation: Relation) {
    return this.table(relation.model).filter((item) =>
      relation.on.every(([local, remote]) => {
        const value = row[local]
        return (
          value !== null &&
          value !== undefined &&
          compare(item[remote], value) === 0
        )
      })
    )
  }

  matches(model: string, row: Row, where: Row | undefined): boolean {
    if (!where) return true
    for (const [key, value] of Object.entries(where)) {
      if (value === undefined) continue
      if (key === "AND") {
        const list = Array.isArray(value) ? value : [value]
        if (!list.every((item) => this.matches(model, row, item as Row)))
          return false
        continue
      }
      if (key === "OR") {
        if (!(value as Row[]).some((item) => this.matches(model, row, item)))
          return false
        continue
      }
      if (key === "NOT") {
        if (this.matches(model, row, value as Row)) return false
        continue
      }
      const relation = RELATIONS[model]?.[key]
      if (relation) {
        const found = this.related(model, row, relation)
        if (value === null) {
          if (found.length) return false
          continue
        }
        if (relation.many) {
          const filter = value as { some?: Row; none?: Row }
          if (
            filter.some &&
            !found.some((item) =>
              this.matches(relation.model, item, filter.some)
            )
          )
            return false
          if (
            filter.none &&
            found.some((item) =>
              this.matches(relation.model, item, filter.none)
            )
          )
            return false
          continue
        }
        const target = found[0]
        if (!target || !this.matches(relation.model, target, value as Row))
          return false
        continue
      }
      if (
        !(key in row) &&
        typeof value === "object" &&
        value !== null &&
        !isOperator(value) &&
        !(value instanceof Date)
      ) {
        // Khóa duy nhất ghép như idDonHang_idCuaHang.
        if (!this.matches(model, row, value as Row)) return false
        continue
      }
      if (!scalarMatches(row[key], value)) return false
    }
    return true
  }

  private sort(model: string, rows: Row[], orderBy: unknown) {
    const list = (
      Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []
    ) as Row[]
    const value = (row: Row, spec: Row): [unknown, string] => {
      const [key, dir] = Object.entries(spec)[0]!
      const relation = RELATIONS[model]?.[key]
      if (relation && typeof dir === "object") {
        const target = this.related(model, row, relation)[0] ?? {}
        const [field, direction] = Object.entries(dir as Row)[0]!
        return [target[field], direction as string]
      }
      return [row[key], dir as string]
    }
    return [...rows].sort((a, b) => {
      for (const spec of list) {
        const [x, dir] = value(a, spec)
        const [y] = value(b, spec)
        const result = compare(x, y)
        if (result) return dir === "desc" ? -result : result
      }
      return 0
    })
  }

  shape(model: string, row: Row, args: Row | undefined): Row {
    const select = args?.select as Row | undefined
    const include = args?.include as Row | undefined
    const out: Row = {}
    if (!select)
      for (const [key, value] of Object.entries(row)) out[key] = value
    const spec = select ?? include ?? {}
    for (const [key, value] of Object.entries(spec)) {
      if (!value) continue
      const relation = RELATIONS[model]?.[key]
      if (!relation) {
        if (select) out[key] = row[key]
        continue
      }
      const nested = value === true ? undefined : (value as Row)
      let found = this.related(model, row, relation).filter((item) =>
        this.matches(relation.model, item, nested?.where as Row | undefined)
      )
      found = this.sort(relation.model, found, nested?.orderBy)
      const shaped = found.map((item) =>
        this.shape(relation.model, item, nested)
      )
      out[key] = relation.many ? shaped : (shaped[0] ?? null)
    }
    return out
  }

  private apply(row: Row, data: Row) {
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue
      if (
        typeof value === "object" &&
        value !== null &&
        !(value instanceof Date) &&
        !Array.isArray(value) &&
        ("increment" in value || "decrement" in value)
      ) {
        const ops = value as { increment?: unknown; decrement?: unknown }
        const delta = ops.increment ?? ops.decrement
        const sign = ops.increment !== undefined ? 1 : -1
        const current = row[key]
        if (typeof current === "number")
          row[key] = current + sign * Number(delta)
        else if (typeof current === "bigint")
          row[key] = current + BigInt(sign) * BigInt(String(delta))
        else
          row[key] = new Prisma.Decimal(String(current ?? "0"))
            .plus(new Prisma.Decimal(String(delta)).times(sign))
            .toString()
        continue
      }
      row[key] = value
    }
  }

  private checkUnique(model: string, row: Row, except?: Row) {
    for (const fields of UNIQUE[model] ?? []) {
      if (
        fields.some((field) => row[field] === null || row[field] === undefined)
      )
        continue
      const clash = this.table(model).some(
        (item) =>
          item !== except &&
          fields.every((field) => compare(item[field], row[field]) === 0)
      )
      if (clash)
        throw new Prisma.PrismaClientKnownRequestError("Unique constraint", {
          code: "P2002",
          clientVersion: "test",
        })
    }
  }

  delegate(model: string, useHooks = true) {
    const find = (args: Row = {}) => {
      const rows = this.sort(
        model,
        this.table(model).filter((row) =>
          this.matches(model, row, args.where as Row)
        ),
        args.orderBy
      )
      const limited =
        typeof args.take === "number" ? rows.slice(0, args.take) : rows
      return limited.map((row) => this.shape(model, row, args))
    }
    const one = (args: Row = {}) => find(args)[0] ?? null
    const create = (args: Row) => {
      const row: Row = { ...(DEFAULTS[model] ?? {}) }
      this.apply(row, args.data as Row)
      this.checkUnique(model, row)
      this.table(model).push(row)
      return this.shape(model, row, args)
    }
    const updateRows = (where: Row, data: Row) => {
      const rows = this.table(model).filter((row) =>
        this.matches(model, row, where)
      )
      for (const row of rows) {
        const next = { ...row }
        this.apply(next, data)
        this.checkUnique(model, next, row)
        Object.assign(row, next)
      }
      return rows
    }
    const methods = {
      findMany: async (args?: Row) => find(args),
      findFirst: async (args?: Row) => one(args),
      findUnique: async (args?: Row) => one(args),
      findUniqueOrThrow: async (args?: Row) => {
        const row = one(args)
        if (!row)
          throw new Prisma.PrismaClientKnownRequestError("Not found", {
            code: "P2025",
            clientVersion: "test",
          })
        return row
      },
      count: async (args: Row = {}) =>
        this.table(model).filter((row) =>
          this.matches(model, row, args.where as Row)
        ).length,
      create: async (args: Row) => create(args),
      updateMany: async (args: Row) => ({
        count: updateRows(args.where as Row, args.data as Row).length,
      }),
      update: async (args: Row) => {
        const rows = updateRows(args.where as Row, args.data as Row)
        if (!rows[0])
          throw new Prisma.PrismaClientKnownRequestError("Not found", {
            code: "P2025",
            clientVersion: "test",
          })
        return this.shape(model, rows[0], args)
      },
      upsert: async (args: Row) => {
        const existing = this.table(model).find((row) =>
          this.matches(model, row, args.where as Row)
        )
        if (existing) {
          updateRows(args.where as Row, args.update as Row)
          return this.shape(model, existing, args)
        }
        return create({ ...args, data: args.create })
      },
      deleteMany: async (args: Row = {}) => {
        const rows = this.table(model)
        const kept = rows.filter(
          (row) => !this.matches(model, row, args.where as Row)
        )
        const count = rows.length - kept.length
        this.tables[model] = kept
        return { count }
      },
    }
    return new Proxy(methods, {
      get: (target, name: string) => {
        const hook = useHooks ? this.hooks[`${model}.${name}`] : undefined
        if (hook) return async (args: Row) => hook(args)
        return target[name as keyof typeof target]
      },
    })
  }

  /** Client có delegate cho mọi model được truy cập và $transaction có rollback. */
  client() {
    const transaction = async (work: (tx: unknown) => Promise<unknown>) => {
      const snapshot = snapshotOf(this.tables)
      try {
        return await work(proxy)
      } catch (error) {
        this.tables = snapshot
        throw error
      }
    }
    const proxy: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_target, property: string) => {
          if (property === "$transaction") return transaction
          if (property === "then") return undefined
          return this.delegate(property)
        },
      }
    )
    return proxy
  }
}
