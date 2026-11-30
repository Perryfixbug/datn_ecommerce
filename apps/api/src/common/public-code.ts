import { InternalServerErrorException, Logger } from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { Prisma } from "../../generated/prisma/client.js"

// Mã nghiệp vụ công khai dùng trên URL trình duyệt thay cho ID số nội bộ.
// Mã chỉ gồm chữ in hoa và số (không có "-") để frontend tách mã khỏi slug ở
// dấu "-" cuối, ví dụ ten-san-pham-SPABC123.

const logger = new Logger("PublicCode")

/** Mã hiển thị dạng tiền tố + thời gian base36 + phần ngẫu nhiên, tối đa 20 ký tự. */
export function displayCode(prefix: string, now: Date = new Date()) {
  const time = now.getTime().toString(36).toUpperCase()
  const random = randomBytes(4).readUInt32BE().toString(36).toUpperCase()
  return (prefix + time + random.padStart(7, "0")).slice(0, 20)
}

/** Chuẩn hóa mã nhận từ URL để tra cứu không phân biệt hoa thường. */
export function normalizeCode(value: string) {
  return value.toUpperCase()
}

/**
 * Mã bắt buộc có sau migration public_codes và sinh mã khi tạo. Thiếu mã là lỗi
 * dữ liệu: ghi log và trả 500 thay vì để lộ ID nội bộ trên URL.
 */
export function requireCode(
  value: string | null | undefined,
  entity: string
): string {
  if (value) return value
  logger.error(`Thiếu mã công khai của ${entity}`)
  throw new InternalServerErrorException({
    code: "PUBLIC_CODE_MISSING",
    message: "Dữ liệu chưa có mã công khai",
  })
}

/** Gốc mã của khiếu nại không gắn đơn hàng. */
export const ORDERLESS_COMPLAINT_BASE = "KN"

export type ComplaintCodeRow = {
  idKhieuNai: bigint
  idNguoiGui: bigint
  idDonHang: bigint | null
  idCuaHang: bigint | null
  thoiGianGui: Date
}

/** Khóa nhóm đánh số khiếu nại: cùng người gửi, cùng đơn chính và cùng đơn shop (hoặc không gắn đơn). */
function complaintGroupKey(row: {
  idNguoiGui: bigint
  idDonHang: bigint | null
  idCuaHang: bigint | null
}) {
  return `${row.idNguoiGui}|${row.idDonHang ?? ""}:${row.idCuaHang ?? ""}`
}

/** So sánh tăng dần theo thời điểm gửi rồi ID, thứ tự dùng để đánh số khiếu nại. */
function compareComplaints(a: ComplaintCodeRow, b: ComplaintCodeRow) {
  const time = a.thoiGianGui.getTime() - b.thoiGianGui.getTime()
  if (time) return time
  return a.idKhieuNai === b.idKhieuNai
    ? 0
    : a.idKhieuNai < b.idKhieuNai
      ? -1
      : 1
}

/**
 * Thứ tự (từ 1) của từng khiếu nại trong nhóm cùng đơn. rows phải gồm mọi khiếu
 * nại của cùng người mua thuộc các nhóm cần tính.
 */
export function complaintPositions(rows: ComplaintCodeRow[]) {
  const groups = new Map<string, ComplaintCodeRow[]>()
  for (const row of rows) {
    const key = complaintGroupKey(row)
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  const positions = new Map<bigint, number>()
  for (const group of groups.values())
    group
      .sort(compareComplaints)
      .forEach((row, index) => positions.set(row.idKhieuNai, index + 1))
  return positions
}

/** Mã hồ sơ khiếu nại: <mã đơn shop hoặc mã đơn chính, hoặc KN>-<thứ tự>. */
export function complaintCaseCode(orderCode: string | null, position: number) {
  return `${orderCode ?? ORDERLESS_COMPLAINT_BASE}-${position}`
}

export type ParsedCaseCode =
  | { kind: "complaint"; base: string; position: number }
  | { kind: "record"; code: string }

const CASE_CODE = /^([A-Za-z0-9]{1,20})(?:-([1-9][0-9]{0,3}))?$/

/**
 * Tách mã hồ sơ: có hậu tố -n là khiếu nại (base là mã đơn hoặc KN), không có là
 * mã báo cáo/tranh chấp. Sai định dạng trả null.
 */
export function parseCaseCode(value: string): ParsedCaseCode | null {
  const match = CASE_CODE.exec(value)
  if (!match) return null
  const base = normalizeCode(match[1]!)
  return match[2]
    ? { kind: "complaint", base, position: Number(match[2]) }
    : { kind: "record", code: base }
}

/**
 * Mã hồ sơ của các khiếu nại, tính theo lô: một truy vấn lấy mọi khiếu nại cùng
 * nhóm (người gửi, đơn) để đánh số, không truy vấn từng khiếu nại.
 */
export async function complaintCaseCodes(
  tx: Prisma.TransactionClient,
  complaints: (ComplaintCodeRow & { orderCode: string | null })[]
): Promise<Map<bigint, string>> {
  const codes = new Map<bigint, string>()
  if (!complaints.length) return codes
  const groups = new Map<string, Prisma.KhieuNaiWhereInput>()
  for (const row of complaints)
    groups.set(complaintGroupKey(row), {
      idNguoiGui: row.idNguoiGui,
      idDonHang: row.idDonHang,
      idCuaHang: row.idCuaHang,
    })
  const siblings = await tx.khieuNai.findMany({
    where: { OR: [...groups.values()] },
    select: {
      idKhieuNai: true,
      idNguoiGui: true,
      idDonHang: true,
      idCuaHang: true,
      thoiGianGui: true,
    },
  })
  const positions = complaintPositions(siblings)
  for (const row of complaints)
    codes.set(
      row.idKhieuNai,
      complaintCaseCode(row.orderCode, positions.get(row.idKhieuNai) ?? 1)
    )
  return codes
}
