import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import type {
  ShopSupportCasesGetSupportCaseResponse,
  ShopSupportCasesListSupportCasesQueryParams,
  ShopSupportCasesListSupportCasesResponse,
  ShopSupportSubmissionsCreateComplaintBody,
  ShopSupportSubmissionsCreateReportBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import {
  complaintCaseCodes,
  displayCode,
  ORDERLESS_COMPLAINT_BASE,
  parseCaseCode,
  requireCode,
} from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { evidenceMoves } from "../../common/media-path.js"
import { MediaService } from "../media/media.service.js"
import {
  exceedsEvidenceLimit,
  isOutcome,
  participantHistory,
} from "./participant-history.js"

export type CaseQuery = z.infer<
  typeof ShopSupportCasesListSupportCasesQueryParams
>
export type ReportInput = z.infer<typeof ShopSupportSubmissionsCreateReportBody>
export type ComplaintInput = z.infer<
  typeof ShopSupportSubmissionsCreateComplaintBody
>
export type EvidenceInput = { note?: string; evidenceUrls?: string[] }
type CasePage = z.infer<typeof ShopSupportCasesListSupportCasesResponse>
type Summary = CasePage["items"][number]
type Detail = z.infer<typeof ShopSupportCasesGetSupportCaseResponse>
type Evidence = Detail["evidence"][number]
type Kind = Summary["kind"]
type Tx = Prisma.TransactionClient

const MAX_ID = 9223372036854775807n
const newId = () => randomBytes(8).readBigUInt64BE() & 0x7fffffffffffffffn || 1n

type CaseKey = { kind: Kind; ids: bigint[] }

function parseCaseId(value: string): CaseKey {
  const [kind, ...parts] = value.split(":")
  const valid =
    (kind === "complaint" || kind === "report"
      ? parts.length === 1
      : kind === "dispute" && parts.length === 2) &&
    parts.every((part) => /^[1-9][0-9]{0,18}$/.test(part))
  if (!valid || parts.some((part) => BigInt(part) > MAX_ID))
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: "caseId không hợp lệ hoặc vượt miền bigint",
    })
  return { kind: kind as Kind, ids: parts.map((part) => BigInt(part)) }
}

function bigintId(value: string, label: string) {
  const id = BigInt(value)
  if (id < 1n || id > MAX_ID)
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: `${label} vượt miền bigint`,
    })
  return id
}

function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy hồ sơ",
  })
}

const complaintSelect = {
  idKhieuNai: true,
  idNguoiGui: true,
  idDonHang: true,
  idCuaHang: true,
  noiDung: true,
  bangChung: true,
  trangThai: true,
  ketQua: true,
  lyDoXuLy: true,
  thoiGianGui: true,
  thoiGianDong: true,
  donHang: { select: { maDonHang: true } },
  donHangRieng: {
    select: {
      maDonHangRieng: true,
      cuaHang: { select: { tenShop: true, maShop: true } },
    },
  },
} satisfies Prisma.KhieuNaiSelect
const reportSelect = {
  idBaoCao: true,
  maBaoCao: true,
  idSanPham: true,
  lyDo: true,
  moTa: true,
  bangChung: true,
  trangThai: true,
  ketQua: true,
  thoiGianGui: true,
  thoiGianDong: true,
  sanPham: {
    select: {
      tenSanPham: true,
      maSanPham: true,
      idCuaHang: true,
      cuaHang: { select: { tenShop: true, maShop: true } },
    },
  },
} satisfies Prisma.BaoCaoSelect
const disputeSelect = {
  idDonHang: true,
  idCuaHang: true,
  maTranhChap: true,
  trangThaiTranhChap: true,
  ketQua: true,
  lyDoPhanQuyet: true,
  thoiGianMo: true,
  thoiDiemPhanXu: true,
  hoanHang: {
    select: {
      lyDoHoan: true,
      moTa: true,
      bangChung: true,
      donHangRieng: {
        select: {
          maDonHangRieng: true,
          cuaHang: { select: { tenShop: true, maShop: true } },
          donHang: { select: { maDonHang: true } },
        },
      },
    },
  },
} satisfies Prisma.TranhChapSelect

type ComplaintRow = Prisma.KhieuNaiGetPayload<{
  select: typeof complaintSelect
}>
type ReportRow = Prisma.BaoCaoGetPayload<{ select: typeof reportSelect }>
type DisputeRow = Prisma.TranhChapGetPayload<{ select: typeof disputeSelect }>

// Bản ghi hồ sơ chuẩn hóa từ ba bảng, giữ khóa sắp xếp và dữ liệu chi tiết.
type CaseRecord = {
  key: CaseKey
  createdAt: Date
  summary: Summary
  reportReason: Detail["reportReason"]
  content: string
  legacyEvidence: string | null
  outcome: string | null
  resolutionReason: string | null
}

function summary(
  key: CaseKey,
  caseCode: string,
  open: boolean,
  createdAt: Date,
  closedAt: Date | null,
  subject: Summary["subject"]
): Summary {
  return {
    caseId: `${key.kind}:${key.ids.join(":")}`,
    caseCode,
    kind: key.kind,
    status: open ? "ChoXuLy" : "DaXuLy",
    subject,
    createdAt: createdAt.toISOString(),
    closedAt: closedAt?.toISOString() ?? null,
  }
}

/** Mã đơn làm gốc mã hồ sơ khiếu nại: đơn shop nếu nhắm một đơn shop, ngược lại đơn chính. */
function complaintOrderCode(row: ComplaintRow) {
  return row.idCuaHang !== null
    ? (row.donHangRieng?.maDonHangRieng ?? null)
    : (row.donHang?.maDonHang ?? null)
}

function complaintRecord(row: ComplaintRow, caseCode: string): CaseRecord {
  const key: CaseKey = { kind: "complaint", ids: [row.idKhieuNai] }
  return {
    key,
    createdAt: row.thoiGianGui,
    summary: summary(
      key,
      caseCode,
      row.trangThai === "ChoXuLy",
      row.thoiGianGui,
      row.thoiGianDong,
      {
        orderId: row.idDonHang?.toString() ?? null,
        orderCode:
          row.donHangRieng?.maDonHangRieng ?? row.donHang?.maDonHang ?? null,
        storeId: row.idCuaHang?.toString() ?? null,
        storeCode: row.donHangRieng?.cuaHang.maShop ?? null,
        storeName: row.donHangRieng?.cuaHang.tenShop ?? null,
        productId: null,
        productCode: null,
        productName: null,
      }
    ),
    reportReason: null,
    content: row.noiDung,
    legacyEvidence: row.bangChung,
    outcome: row.ketQua,
    resolutionReason: row.lyDoXuLy,
  }
}

function reportRecord(row: ReportRow): CaseRecord {
  const key: CaseKey = { kind: "report", ids: [row.idBaoCao] }
  return {
    key,
    createdAt: row.thoiGianGui,
    summary: summary(
      key,
      requireCode(row.maBaoCao, "báo cáo"),
      row.trangThai === "ChoXuLy",
      row.thoiGianGui,
      row.thoiGianDong,
      {
        orderId: null,
        orderCode: null,
        storeId: row.sanPham.idCuaHang.toString(),
        storeCode: row.sanPham.cuaHang.maShop,
        storeName: row.sanPham.cuaHang.tenShop,
        productId: row.idSanPham.toString(),
        productCode: row.sanPham.maSanPham,
        productName: row.sanPham.tenSanPham,
      }
    ),
    reportReason: row.lyDo as Detail["reportReason"],
    content: row.moTa ?? "",
    legacyEvidence: row.bangChung,
    outcome: row.ketQua,
    // BaoCao không có cột lý do; lấy từ mục kết luận trong lịch sử.
    resolutionReason: null,
  }
}

function disputeRecord(row: DisputeRow): CaseRecord {
  const key: CaseKey = { kind: "dispute", ids: [row.idDonHang, row.idCuaHang] }
  const order = row.hoanHang.donHangRieng
  return {
    key,
    createdAt: row.thoiGianMo,
    summary: summary(
      key,
      requireCode(row.maTranhChap, "tranh chấp"),
      row.trangThaiTranhChap === "ChoXuLy",
      row.thoiGianMo,
      row.thoiDiemPhanXu,
      {
        orderId: row.idDonHang.toString(),
        orderCode: order.maDonHangRieng ?? order.donHang.maDonHang ?? null,
        storeId: row.idCuaHang.toString(),
        storeCode: order.cuaHang.maShop,
        storeName: order.cuaHang.tenShop,
        productId: null,
        productCode: null,
        productName: null,
      }
    ),
    reportReason: null,
    content: [row.hoanHang.lyDoHoan, row.hoanHang.moTa]
      .filter((part) => part)
      .join("\n"),
    legacyEvidence: row.hoanHang.bangChung,
    outcome: row.ketQua,
    resolutionReason: row.lyDoPhanQuyet,
  }
}

// Thứ tự giảm dần: thời điểm tạo, rồi CaseId (loại theo chuỗi, các ID theo số).
function compareDesc(a: CaseRecord, b: CaseRecord) {
  const time = b.createdAt.getTime() - a.createdAt.getTime()
  if (time) return time
  if (a.key.kind !== b.key.kind) return a.key.kind < b.key.kind ? 1 : -1
  for (let index = 0; index < a.key.ids.length; index++) {
    const diff = b.key.ids[index]! - a.key.ids[index]!
    if (diff) return diff > 0n ? 1 : -1
  }
  return 0
}

type Cursor = { at: Date; key: CaseKey }

// Điều kiện "sau cursor" theo từng loại, ứng với compareDesc.
function afterCursor<W>(
  cursor: Cursor | null,
  kind: Kind,
  time: (filter: { lt: Date } | Date | { lte: Date }) => W,
  sameTime: (ids: bigint[]) => W[]
): W[] | undefined {
  if (!cursor) return undefined
  if (kind > cursor.key.kind) return [time({ lt: cursor.at })]
  if (kind < cursor.key.kind) return [time({ lte: cursor.at })]
  return [time({ lt: cursor.at }), ...sameTime(cursor.key.ids)]
}

function evidenceView(row: {
  benGui: string
  ghiChu: string | null
  urls: string[]
  thoiGianGui: Date
}): Evidence {
  return {
    submittedBy: row.benGui as Evidence["submittedBy"],
    note: row.ghiChu,
    urls: row.urls,
    submittedAt: row.thoiGianGui.toISOString(),
  }
}

function caseWhere(key: CaseKey) {
  return key.kind === "complaint"
    ? { idKhieuNai: key.ids[0]! }
    : key.kind === "report"
      ? { idBaoCao: key.ids[0]! }
      : { idDonHang: key.ids[0]!, idCuaHang: key.ids[1]! }
}

@Injectable()
export class ShopSupportService {
  constructor(
    private readonly db: PrismaService,
    private readonly media: MediaService
  ) {}

  async list(buyerId: bigint, query: CaseQuery): Promise<CasePage> {
    let cursor: Cursor | null = null
    if (query.cursor) {
      const [at, caseId] = query.cursor.split("|")
      cursor = { at: new Date(at!), key: parseCaseId(caseId!) }
      if (Number.isNaN(cursor.at.getTime()))
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Cursor không hợp lệ",
        })
    }
    const take = query.limit + 1
    const wants = (kind: Kind) => !query.kind || query.kind === kind
    const status = (open: string) =>
      query.status === "ChoXuLy"
        ? open
        : query.status === "DaXuLy"
          ? { not: open }
          : undefined

    return this.db.$transaction(
      async (tx) => {
        const complaintWhere: Prisma.KhieuNaiWhereInput = {
          idNguoiGui: buyerId,
          trangThai: status("ChoXuLy"),
        }
        const reportWhere: Prisma.BaoCaoWhereInput = {
          idNguoiMua: buyerId,
          trangThai: status("ChoXuLy"),
        }
        const disputeWhere: Prisma.TranhChapWhereInput = {
          hoanHang: { donHangRieng: { donHang: { idNguoiMua: buyerId } } },
          trangThaiTranhChap: status("ChoXuLy"),
        }
        const [complaints, reports, disputes, totals] = await Promise.all([
          wants("complaint")
            ? tx.khieuNai.findMany({
                where: {
                  ...complaintWhere,
                  OR: afterCursor<Prisma.KhieuNaiWhereInput>(
                    cursor,
                    "complaint",
                    (thoiGianGui) => ({ thoiGianGui }),
                    ([id]) => [
                      { thoiGianGui: cursor!.at, idKhieuNai: { lt: id! } },
                    ]
                  ),
                },
                orderBy: [{ thoiGianGui: "desc" }, { idKhieuNai: "desc" }],
                take,
                select: complaintSelect,
              })
            : [],
          wants("report")
            ? tx.baoCao.findMany({
                where: {
                  ...reportWhere,
                  OR: afterCursor<Prisma.BaoCaoWhereInput>(
                    cursor,
                    "report",
                    (thoiGianGui) => ({ thoiGianGui }),
                    ([id]) => [
                      { thoiGianGui: cursor!.at, idBaoCao: { lt: id! } },
                    ]
                  ),
                },
                orderBy: [{ thoiGianGui: "desc" }, { idBaoCao: "desc" }],
                take,
                select: reportSelect,
              })
            : [],
          wants("dispute")
            ? tx.tranhChap.findMany({
                where: {
                  ...disputeWhere,
                  OR: afterCursor<Prisma.TranhChapWhereInput>(
                    cursor,
                    "dispute",
                    (thoiGianMo) => ({ thoiGianMo }),
                    ([order, store]) => [
                      { thoiGianMo: cursor!.at, idDonHang: { lt: order! } },
                      {
                        thoiGianMo: cursor!.at,
                        idDonHang: order!,
                        idCuaHang: { lt: store! },
                      },
                    ]
                  ),
                },
                orderBy: [
                  { thoiGianMo: "desc" },
                  { idDonHang: "desc" },
                  { idCuaHang: "desc" },
                ],
                take,
                select: disputeSelect,
              })
            : [],
          Promise.all([
            wants("complaint")
              ? tx.khieuNai.count({ where: complaintWhere })
              : 0,
            wants("report") ? tx.baoCao.count({ where: reportWhere }) : 0,
            wants("dispute") ? tx.tranhChap.count({ where: disputeWhere }) : 0,
          ]),
        ])
        const codes = await complaintCaseCodes(
          tx,
          complaints.map((row) => ({
            ...row,
            orderCode: complaintOrderCode(row),
          }))
        )
        const records = [
          ...complaints.map((row) =>
            complaintRecord(row, codes.get(row.idKhieuNai)!)
          ),
          ...reports.map(reportRecord),
          ...disputes.map(disputeRecord),
        ].sort(compareDesc)
        const page = records.slice(0, query.limit)
        const last = records.length > query.limit ? page.at(-1)! : null
        return {
          items: page.map((record) => record.summary),
          nextCursor: last
            ? `${last.createdAt.toISOString()}|${last.summary.caseId}`
            : null,
          total: totals.reduce((sum, count) => sum + count, 0),
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async detail(
    buyerId: bigint,
    caseId: string,
    tx: Tx = this.db
  ): Promise<Detail> {
    const key = parseCaseId(caseId)
    const record = await this.record(tx, buyerId, key)
    const where = caseWhere(key)
    const [evidence, staff] = await Promise.all([
      tx.bangChungHoSo.findMany({
        where,
        orderBy: [{ thoiGianGui: "asc" }, { idBangChung: "asc" }],
        select: {
          benGui: true,
          nguon: true,
          ghiChu: true,
          urls: true,
          thoiGianGui: true,
        },
      }),
      tx.lichSuXuLy.findMany({
        where,
        orderBy: [{ thoiGian: "asc" }, { idLichSuXuLy: "asc" }],
        select: { hanhDong: true, ghiChu: true, thoiGian: true },
      }),
    ])
    const open = record.summary.status === "ChoXuLy"
    const conclusion = staff.filter((row) => isOutcome(row.hanhDong)).at(-1)
    const legacy: Evidence[] = record.legacyEvidence
      ? [
          {
            submittedBy: "NguoiMua",
            note: record.legacyEvidence,
            urls: [],
            submittedAt: record.summary.createdAt,
          },
        ]
      : []
    return {
      ...record.summary,
      reportReason: record.reportReason,
      content: record.content,
      canAddEvidence: open,
      evidence: [...legacy, ...evidence.map(evidenceView)],
      outcome: !open && isOutcome(record.outcome) ? record.outcome : null,
      resolutionReason: open
        ? null
        : (record.resolutionReason ?? conclusion?.ghiChu ?? null),
      history: participantHistory(record.createdAt, evidence, staff),
    }
  }

  /**
   * Chi tiết hồ sơ theo mã công khai. Mọi truy vấn đều giới hạn theo người mua nên
   * mã của người khác, mã sai hoặc thứ tự khiếu nại không tồn tại đều trả 404.
   */
  async detailByCode(buyerId: bigint, caseCode: string): Promise<Detail> {
    const parsed = parseCaseCode(caseCode) ?? notFound()
    const own = { idNguoiMua: buyerId }
    if (parsed.kind === "record") {
      const [report, dispute] = await Promise.all([
        this.db.baoCao.findFirst({
          where: { maBaoCao: parsed.code, ...own },
          select: { idBaoCao: true },
        }),
        this.db.tranhChap.findFirst({
          where: {
            maTranhChap: parsed.code,
            hoanHang: { donHangRieng: { donHang: own } },
          },
          select: { idDonHang: true, idCuaHang: true },
        }),
      ])
      if (report) return this.detail(buyerId, `report:${report.idBaoCao}`)
      if (dispute)
        return this.detail(
          buyerId,
          `dispute:${dispute.idDonHang}:${dispute.idCuaHang}`
        )
      notFound()
    }
    let group: { idDonHang: bigint | null; idCuaHang: bigint | null } | null =
      null
    if (parsed.base === ORDERLESS_COMPLAINT_BASE)
      group = { idDonHang: null, idCuaHang: null }
    else {
      const [shopOrder, order] = await Promise.all([
        this.db.donHangRieng.findFirst({
          where: { maDonHangRieng: parsed.base, donHang: own },
          select: { idDonHang: true, idCuaHang: true },
        }),
        this.db.donHang.findFirst({
          where: { maDonHang: parsed.base, ...own },
          select: { idDonHang: true },
        }),
      ])
      group = shopOrder
        ? { idDonHang: shopOrder.idDonHang, idCuaHang: shopOrder.idCuaHang }
        : order
          ? { idDonHang: order.idDonHang, idCuaHang: null }
          : null
    }
    if (!group) notFound()
    const [complaint] = await this.db.khieuNai.findMany({
      where: { idNguoiGui: buyerId, ...group },
      orderBy: [{ thoiGianGui: "asc" }, { idKhieuNai: "asc" }],
      skip: parsed.position - 1,
      take: 1,
      select: { idKhieuNai: true },
    })
    if (!complaint) notFound()
    return this.detail(buyerId, `complaint:${complaint.idKhieuNai}`)
  }

  async createReport(buyerId: bigint, raw: ReportInput): Promise<Detail> {
    // Mã báo cáo sinh trước để chuyển bằng chứng tạm vào anha/ho-so/<BC…>.
    const code = displayCode("BC", new Date())
    return this.media.commit(
      buyerId,
      evidenceMoves(code, raw.evidenceUrls),
      (resolve) =>
        this.insertReport(buyerId, code, {
          ...raw,
          evidenceUrls: raw.evidenceUrls?.map((url) => resolve(url)),
        })
    )
  }

  private async insertReport(
    buyerId: bigint,
    code: string,
    input: ReportInput
  ): Promise<Detail> {
    const idSanPham = bigintId(input.productId, "productId")
    try {
      return await this.db.$transaction(async (tx) => {
        const product = await tx.sanPham.findFirst({
          where: {
            idSanPham,
            trangThai: "Hien",
            moderationStatus: { not: "TuChoi" },
            deletedAt: null,
            cuaHang: { trangThai: "HoatDong", trangThaiXacMinh: "DaXacMinh" },
          },
          select: { idSanPham: true },
        })
        if (!product)
          throw new NotFoundException({
            code: "NOT_FOUND",
            message: "Không tìm thấy sản phẩm",
          })
        const open = await tx.baoCao.findFirst({
          where: { idNguoiMua: buyerId, idSanPham, trangThai: "ChoXuLy" },
          select: { idBaoCao: true },
        })
        if (open) this.duplicateReport()
        const id = newId()
        const now = new Date()
        await tx.baoCao.create({
          data: {
            idBaoCao: id,
            maBaoCao: code,
            idNguoiMua: buyerId,
            idSanPham,
            lyDo: input.reason,
            moTa: input.description.trim(),
            trangThai: "ChoXuLy",
            thoiGianGui: now,
            updatedAt: now,
          },
        })
        await this.initialEvidence(
          tx,
          { idBaoCao: id },
          buyerId,
          input.evidenceUrls,
          now
        )
        return this.detail(buyerId, `report:${id}`, tx)
      })
    } catch (error) {
      // Unique một phần uq_baocao_nguoimua_sanpham_mo chặn gửi đồng thời.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        this.duplicateReport()
      throw error
    }
  }

  async createComplaint(buyerId: bigint, raw: ComplaintInput): Promise<Detail> {
    const idDonHang = bigintId(raw.orderId, "orderId")
    const idCuaHang = raw.storeId ? bigintId(raw.storeId, "storeId") : null
    const code = await this.nextComplaintCode(buyerId, idDonHang, idCuaHang)
    return this.media.commit(
      buyerId,
      code ? evidenceMoves(code, raw.evidenceUrls) : [],
      (resolve) =>
        this.insertComplaint(buyerId, idDonHang, idCuaHang, {
          ...raw,
          evidenceUrls: raw.evidenceUrls?.map((url) => resolve(url)),
        })
    )
  }

  /**
   * Mã hồ sơ dự kiến của khiếu nại sắp tạo (<mã đơn>-<n>) để đặt thư mục bằng
   * chứng; null khi đơn không thuộc người mua (giao dịch sẽ trả 404). Gửi đồng
   * thời có thể lệch thứ tự n nhưng chỉ ảnh hưởng tên thư mục.
   */
  private async nextComplaintCode(
    buyerId: bigint,
    idDonHang: bigint,
    idCuaHang: bigint | null
  ) {
    const own = { idNguoiMua: buyerId }
    const base =
      idCuaHang === null
        ? (
            await this.db.donHang.findFirst({
              where: { idDonHang, ...own },
              select: { maDonHang: true },
            })
          )?.maDonHang
        : (
            await this.db.donHangRieng.findFirst({
              where: { idDonHang, idCuaHang, donHang: own },
              select: { maDonHangRieng: true },
            })
          )?.maDonHangRieng
    if (!base) return null
    const count = await this.db.khieuNai.count({
      where: { idNguoiGui: buyerId, idDonHang, idCuaHang },
    })
    return `${base}-${count + 1}`
  }

  private insertComplaint(
    buyerId: bigint,
    idDonHang: bigint,
    idCuaHang: bigint | null,
    input: ComplaintInput
  ): Promise<Detail> {
    return this.db.$transaction(async (tx) => {
      const order = await tx.donHang.findFirst({
        where: { idDonHang, idNguoiMua: buyerId },
        select: { idDonHang: true },
      })
      const shopOrder =
        order && idCuaHang !== null
          ? await tx.donHangRieng.findFirst({
              where: { idDonHang, idCuaHang },
              select: { idCuaHang: true },
            })
          : order
      if (!order || !shopOrder)
        throw new NotFoundException({
          code: "NOT_FOUND",
          message: "Không tìm thấy đơn hàng",
        })
      const id = newId()
      const now = new Date()
      await tx.khieuNai.create({
        data: {
          idKhieuNai: id,
          idNguoiGui: buyerId,
          idDonHang,
          idCuaHang,
          noiDung: input.content.trim(),
          trangThai: "ChoXuLy",
          thoiGianGui: now,
          updatedAt: now,
        },
      })
      await this.initialEvidence(
        tx,
        { idKhieuNai: id },
        buyerId,
        input.evidenceUrls,
        now
      )
      return this.detail(buyerId, `complaint:${id}`, tx)
    })
  }

  async addEvidence(
    buyerId: bigint,
    caseId: string,
    input: EvidenceInput
  ): Promise<Evidence> {
    const key = parseCaseId(caseId)
    // Đọc mã hồ sơ ngoài giao dịch để đặt thư mục; hồ sơ không thuộc người mua trả 404.
    const { summary: current } = await this.record(this.db, buyerId, key)
    return this.media.commit(
      buyerId,
      evidenceMoves(current.caseCode, input.evidenceUrls),
      (resolve) =>
        this.appendEvidence(
          buyerId,
          key,
          input,
          (input.evidenceUrls ?? []).map((url) => resolve(url))
        )
    )
  }

  private appendEvidence(
    buyerId: bigint,
    key: CaseKey,
    input: EvidenceInput,
    urls: string[]
  ): Promise<Evidence> {
    return this.db.$transaction(async (tx) => {
      await this.record(tx, buyerId, key)
      const now = new Date()
      const where = caseWhere(key)
      // Cập nhật có điều kiện khóa hàng hồ sơ: hồ sơ vừa kết luận trả 409 và các lần
      // bổ sung đồng thời được xếp hàng nên tổng URL đếm sau khóa luôn chính xác.
      const locked =
        key.kind === "complaint"
          ? await tx.khieuNai.updateMany({
              where: { idKhieuNai: key.ids[0]!, trangThai: "ChoXuLy" },
              data: { updatedAt: now },
            })
          : key.kind === "report"
            ? await tx.baoCao.updateMany({
                where: { idBaoCao: key.ids[0]!, trangThai: "ChoXuLy" },
                data: { updatedAt: now },
              })
            : await tx.tranhChap.updateMany({
                where: {
                  idDonHang: key.ids[0]!,
                  idCuaHang: key.ids[1]!,
                  trangThaiTranhChap: "ChoXuLy",
                },
                data: { updatedAt: now },
              })
      if (locked.count !== 1)
        throw new ConflictException({
          code: "CASE_CLOSED",
          message: "Hồ sơ đã kết luận, không thể bổ sung",
        })
      const existing = await tx.bangChungHoSo.findMany({
        where,
        select: { urls: true },
      })
      const used = existing.reduce((sum, row) => sum + row.urls.length, 0)
      if (exceedsEvidenceLimit(used, urls.length))
        throw new ConflictException({
          code: "EVIDENCE_LIMIT_EXCEEDED",
          message: "Tổng URL bằng chứng của hồ sơ vượt quá 6",
        })
      const row = await tx.bangChungHoSo.create({
        data: {
          idBangChung: newId(),
          ...where,
          idNguoiGui: buyerId,
          benGui: "NguoiMua",
          nguon: "BoSung",
          ghiChu: input.note?.trim() || null,
          urls,
          thoiGianGui: now,
        },
        select: { benGui: true, ghiChu: true, urls: true, thoiGianGui: true },
      })
      return evidenceView(row)
    })
  }

  // Đọc hồ sơ với điều kiện người mua là bên gửi; không thuộc người mua trả 404.
  private async record(tx: Tx, buyerId: bigint, key: CaseKey) {
    if (key.kind === "complaint") {
      const row = await tx.khieuNai.findFirst({
        where: { idKhieuNai: key.ids[0]!, idNguoiGui: buyerId },
        select: complaintSelect,
      })
      if (!row) notFound()
      const codes = await complaintCaseCodes(tx, [
        { ...row, orderCode: complaintOrderCode(row) },
      ])
      return complaintRecord(row, codes.get(row.idKhieuNai)!)
    }
    if (key.kind === "report") {
      const row = await tx.baoCao.findFirst({
        where: { idBaoCao: key.ids[0]!, idNguoiMua: buyerId },
        select: reportSelect,
      })
      return row ? reportRecord(row) : notFound()
    }
    const row = await tx.tranhChap.findFirst({
      where: {
        idDonHang: key.ids[0]!,
        idCuaHang: key.ids[1]!,
        hoanHang: { donHangRieng: { donHang: { idNguoiMua: buyerId } } },
      },
      select: disputeSelect,
    })
    return row ? disputeRecord(row) : notFound()
  }

  private async initialEvidence(
    tx: Tx,
    target: { idBaoCao: bigint } | { idKhieuNai: bigint },
    buyerId: bigint,
    urls: string[] | undefined,
    now: Date
  ) {
    if (!urls?.length) return
    await tx.bangChungHoSo.create({
      data: {
        idBangChung: newId(),
        ...target,
        idNguoiGui: buyerId,
        benGui: "NguoiMua",
        nguon: "TaoHoSo",
        ghiChu: null,
        urls,
        thoiGianGui: now,
      },
    })
  }

  private duplicateReport(): never {
    throw new ConflictException({
      code: "REPORT_ALREADY_OPEN",
      message: "Bạn đã có báo cáo đang chờ xử lý cho sản phẩm này",
    })
  }
}
