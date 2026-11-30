import { Prisma } from "../generated/prisma/client.js"

// Bảng giả lập trong bộ nhớ cho kiểm thử HTTP các module shop. Hiểu tập con where
// mà service dùng (bằng, lt/lte/gt/gte, not, isEmpty, some, OR/AND/NOT, quan hệ lồng)
// để fixture bỏ điều kiện quyền sẽ làm test thất bại. Không thay kiểm thử DB thật.

export type Row = Record<string, unknown>
type Where = Record<string, unknown> | undefined

const OPS = ["lt", "lte", "gt", "gte", "not", "isEmpty", "in"]

function compare(value: unknown, target: unknown) {
  if (value instanceof Date && target instanceof Date)
    return value.getTime() - target.getTime()
  if (typeof value === "bigint" && typeof target === "bigint")
    return value < target ? -1 : value > target ? 1 : 0
  if (typeof value === "number" && typeof target === "number")
    return value - target
  return String(value) < String(target)
    ? -1
    : String(value) > String(target)
      ? 1
      : 0
}

function equal(value: unknown, target: unknown) {
  if (target === null) return value === null || value === undefined
  if (target instanceof Date)
    return value instanceof Date && value.getTime() === target.getTime()
  return value === target
}

function matches(row: Row, where: Where): boolean {
  if (!where) return true
  return Object.entries(where).every(([key, condition]) => {
    if (condition === undefined) return true
    if (key === "OR") return (condition as Row[]).some((w) => matches(row, w))
    if (key === "AND") return (condition as Row[]).every((w) => matches(row, w))
    if (key === "NOT") return !matches(row, condition as Row)
    const value = row[key]
    if (
      condition === null ||
      condition instanceof Date ||
      typeof condition !== "object"
    )
      return equal(value, condition)
    const ops = condition as Row
    if ("some" in ops)
      return ((value as Row[] | undefined) ?? []).some((item) =>
        matches(item, ops.some as Row)
      )
    if (Object.keys(ops).some((op) => OPS.includes(op)))
      return Object.entries(ops).every(([op, target]) => {
        if (target === undefined) return true
        if (op === "not")
          return target !== null &&
            typeof target === "object" &&
            !(target instanceof Date)
            ? !matches({ v: value }, { v: target })
            : !equal(value, target)
        if (op === "isEmpty")
          return ((value as unknown[]).length === 0) === target
        if (op === "in")
          return (target as unknown[]).some((t) => equal(value, t))
        if (value === null || value === undefined) return false
        const diff = compare(value, target)
        return op === "lt"
          ? diff < 0
          : op === "lte"
            ? diff <= 0
            : op === "gt"
              ? diff > 0
              : diff >= 0
      })
    // Quan hệ lồng: điều kiện áp lên đối tượng con.
    return value !== null && value !== undefined && matches(value as Row, ops)
  })
}

// Khóa phức hợp Prisma, ví dụ { idNguoiMua_idCuaHang: { ... } }, được trải phẳng.
function flatten(where: Row): Row {
  const result: Row = {}
  for (const [key, value] of Object.entries(where))
    if (
      key.includes("_") &&
      value &&
      typeof value === "object" &&
      !(value instanceof Date)
    )
      Object.assign(result, value)
    else result[key] = value
  return result
}

function sort(rows: Row[], orderBy: unknown) {
  const orders = (
    Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []
  ) as Record<string, "asc" | "desc">[]
  return [...rows].sort((a, b) => {
    for (const order of orders) {
      const [field, direction] = Object.entries(order)[0]!
      const diff = compare(a[field], b[field])
      if (diff) return direction === "desc" ? -diff : diff
    }
    return 0
  })
}

export class Table<T extends Row> {
  writes = 0
  constructor(
    public rows: T[],
    private readonly options: {
      key?: (keyof T & string)[]
      view?: (row: T) => Row
      defaults?: Partial<T>
    } = {}
  ) {}

  private view(row: T): Row {
    return this.options.view ? { ...row, ...this.options.view(row) } : row
  }

  private filter(where: Where) {
    return this.rows.filter((row) => matches(this.view(row), where))
  }

  findMany = async (
    args: { where?: Row; orderBy?: unknown; skip?: number; take?: number } = {}
  ) =>
    sort(
      this.filter(args.where).map((row) => this.view(row)),
      args.orderBy
    ).slice(args.skip ?? 0, (args.skip ?? 0) + (args.take ?? Infinity))

  findFirst = async (args: { where?: Row; orderBy?: unknown } = {}) =>
    (await this.findMany({ ...args, take: 1 }))[0] ?? null

  findUnique = async (args: { where: Row }) =>
    (await this.findMany({ where: flatten(args.where), take: 1 }))[0] ?? null

  count = async (args: { where?: Row } = {}) => this.filter(args.where).length

  create = async (args: { data: Row }) => {
    const row = { ...this.options.defaults, ...args.data } as T
    const key = this.options.key
    if (
      key &&
      this.rows.some((other) => key.every((k) => equal(other[k], row[k])))
    )
      throw new Prisma.PrismaClientKnownRequestError("duplicate", {
        code: "P2002",
        clientVersion: "test",
      })
    this.writes++
    this.rows.push(row)
    return this.view(row)
  }

  updateMany = async (args: { where?: Row; data: Row }) => {
    const targets = this.filter(args.where)
    for (const row of targets) Object.assign(row, args.data)
    if (targets.length) this.writes++
    return { count: targets.length }
  }

  update = async (args: { where: Row; data: Row }) => {
    const row = this.filter(flatten(args.where))[0]
    if (!row) throw new Error("Record not found")
    Object.assign(row, args.data)
    this.writes++
    return this.view(row)
  }

  groupBy = async (args: { by: string[]; where?: Row }) => {
    const groups = new Map<string, Row>()
    for (const row of this.filter(args.where)) {
      const id = args.by.map((field) => String(row[field])).join("|")
      const group = groups.get(id) ?? {
        ...Object.fromEntries(args.by.map((field) => [field, row[field]])),
        _count: { _all: 0 },
      }
      ;(group._count as { _all: number })._all++
      groups.set(id, group)
    }
    return [...groups.values()]
  }
}
