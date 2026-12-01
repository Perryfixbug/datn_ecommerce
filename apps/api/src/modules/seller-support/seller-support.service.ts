import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import type {
  SellerSupportCasesGetSellerCaseResponse,
  SellerSupportCasesListSellerCasesQueryParams,
  SellerSupportCasesListSellerCasesResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { evidenceMoves } from "../../common/media-path.js"
import { MediaService } from "../media/media.service.js"
import { findOwnedStore } from "../seller-account/seller-store-access.js"
import {
  exceedsEvidenceLimit,
  isOutcome,
  participantHistory,
} from "../shop-support/participant-history.js"

export type SellerCaseQuery = z.infer<
  typeof SellerSupportCasesListSellerCasesQueryParams
>
export type SellerEvidenceInput = { note?: string; evidenceUrls?: string[] }
type Page = z.infer<typeof SellerSupportCasesListSellerCasesResponse>
type Summary = Page["items"][number]
type Detail = z.infer<typeof SellerSupportCasesGetSellerCaseResponse>
type Evidence = Detail["evidence"][number]
type Tx = Prisma.TransactionClient
type Key = { idDonHang: bigint; idCuaHang: bigint }

const MAX_ID = 9223372036854775807n
const ID = /^[1-9][0-9]{0,18}$/
const newId = () => randomBytes(8).readBigUInt64BE() & 0x7fffffffffffffffn || 1n

function invalid(message: string): never {
  throw new BadRequestException({ code: "VALIDATION_ERROR", message })
}

function notFound(): never {
  throw new NotFoundException({
    code: "NOT_FOUND",
    message: "Không tìm thấy hồ sơ",
  })
}

// DisputeId = dispute:<orderId>:<storeId>; trả null khi không phải tranh chấp hợp lệ.
function parseDisputeId(value: string): Key | null {
  const [kind, ...parts] = value.split(":")
  if (
    kind !== "dispute" ||
    parts.length !== 2 ||
    !parts.every((part) => ID.test(part) && BigInt(part) <= MAX_ID)
  )
    return null
  return { idDonHang: BigInt(parts[0]!), idCuaHang: BigInt(parts[1]!) }
}

// Tranh chấp của gian hàng khác trả 404, không lộ sự tồn tại.
function storeDispute(store: bigint, caseId: string): Key {
  const key = parseDisputeId(caseId)
  if (!key) invalid("caseId không hợp lệ hoặc vượt miền bigint")
  if (key.idCuaHang !== store) notFound()
  return key
}

const disputeSelect = {
  idDonHang: true,
  idCuaHang: true,
  trangThaiTranhChap: true,
  ketQua: true,
  lyDoPhanQuyet: true,
  thoiGianMo: true,
  thoiDiemPhanXu: true,
  hoanHang: {
    select: {
      lyDoHoan: true,
      bangChung: true,
      lyDoTuChoi: true,
      thoiGianTuChoi: true,
      thoiGianGui: true,
      donHangRieng: {
        select: {
          maDonHangRieng: true,
          cuaHang: { select: { tenShop: true, maShop: true } },
          donHang: {
            select: {
              maDonHang: true,
              nguoiMua: { select: { nguoiDung: { select: { hoTen: true } } } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.TranhChapSelect
type DisputeRow = Prisma.TranhChapGetPayload<{ select: typeof disputeSelect }>

function summary(row: DisputeRow): Summary {
  const order = row.hoanHang.donHangRieng
  return {
    caseId: `dispute:${row.idDonHang}:${row.idCuaHang}`,
    status: row.trangThaiTranhChap === "ChoXuLy" ? "ChoXuLy" : "DaXuLy",
    subject: {
      orderId: row.idDonHang.toString(),
      orderCode: order.maDonHangRieng ?? order.donHang.maDonHang ?? null,
      storeId: row.idCuaHang.toString(),
      storeCode: order.cuaHang.maShop,
      storeName: order.cuaHang.tenShop,
      productId: null,
      productCode: null,
      productName: null,
    },
    // Chỉ tên hiển thị; không trả email hoặc số điện thoại người mua.
    buyerName: order.donHang.nguoiMua.nguoiDung.hoTen,
    createdAt: row.thoiGianMo.toISOString(),
    closedAt: row.thoiDiemPhanXu?.toISOString() ?? null,
  }
}

const evidenceSelect = {
  benGui: true,
  nguon: true,
  ghiChu: true,
  urls: true,
  thoiGianGui: true,
} satisfies Prisma.BangChungHoSoSelect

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

@Injectable()
export class SellerSupportService {
  constructor(
    private readonly db: PrismaService,
    private readonly media: MediaService
  ) {}

  async list(
    seller: bigint,
    store: bigint,
    query: SellerCaseQuery
  ): Promise<Page> {
    let cursor: { at: Date; key: Key } | null = null
    if (query.cursor) {
      const [at, caseId] = query.cursor.split("|")
      const key = parseDisputeId(caseId ?? "")
      const time = new Date(at!)
      if (!key || Number.isNaN(time.getTime())) invalid("Cursor không hợp lệ")
      cursor = { at: time, key }
    }
    const where: Prisma.TranhChapWhereInput = {
      idCuaHang: store,
      trangThaiTranhChap:
        query.status === "ChoXuLy"
          ? "ChoXuLy"
          : query.status === "DaXuLy"
            ? { not: "ChoXuLy" }
            : undefined,
    }
    return this.db.$transaction(
      async (tx) => {
        await findOwnedStore(tx, store, seller)
        // idCuaHang cố định trong gian hàng nên thứ tự caseId giảm dần là idDonHang giảm dần.
        const [rows, total] = await Promise.all([
          tx.tranhChap.findMany({
            where: {
              ...where,
              OR: cursor
                ? [
                    { thoiGianMo: { lt: cursor.at } },
                    {
                      thoiGianMo: cursor.at,
                      idDonHang: { lt: cursor.key.idDonHang },
                    },
                  ]
                : undefined,
            },
            orderBy: [{ thoiGianMo: "desc" }, { idDonHang: "desc" }],
            take: query.limit + 1,
            select: disputeSelect,
          }),
          tx.tranhChap.count({ where }),
        ])
        const items = rows.slice(0, query.limit).map(summary)
        const last = rows.length > query.limit ? items.at(-1)! : null
        return {
          items,
          nextCursor: last ? `${last.createdAt}|${last.caseId}` : null,
          total,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async detail(
    seller: bigint,
    store: bigint,
    caseId: string,
    tx: Tx = this.db
  ): Promise<Detail> {
    const key = storeDispute(store, caseId)
    await findOwnedStore(tx, store, seller)
    const row = await tx.tranhChap.findFirst({
      where: key,
      select: disputeSelect,
    })
    if (!row) notFound()
    const [evidence, staff] = await Promise.all([
      tx.bangChungHoSo.findMany({
        where: key,
        orderBy: [{ thoiGianGui: "asc" }, { idBangChung: "asc" }],
        select: evidenceSelect,
      }),
      tx.lichSuXuLy.findMany({
        where: key,
        orderBy: [{ thoiGian: "asc" }, { idLichSuXuLy: "asc" }],
        select: { hanhDong: true, ghiChu: true, thoiGian: true },
      }),
    ])
    const base = summary(row)
    const open = base.status === "ChoXuLy"
    const ret = row.hoanHang
    const entries: Evidence[] = []
    // Bằng chứng văn bản cũ của yêu cầu hoàn (trước khi có BangChungHoSo).
    if (ret.bangChung)
      entries.push({
        submittedBy: "NguoiMua",
        note: ret.bangChung,
        urls: [],
        submittedAt: ret.thoiGianGui.toISOString(),
      })
    // Lý do từ chối của shop gắn vào mục bằng chứng từ chối; không có URL thì tạo mục riêng.
    let refusalShown = !ret.lyDoTuChoi
    for (const item of evidence) {
      const view = evidenceView(item)
      if (item.nguon === "TuChoi" && !refusalShown && view.note === null) {
        view.note = ret.lyDoTuChoi
        refusalShown = true
      }
      entries.push(view)
    }
    if (!refusalShown)
      entries.push({
        submittedBy: "CuaHang",
        note: ret.lyDoTuChoi,
        urls: [],
        submittedAt: (ret.thoiGianTuChoi ?? row.thoiGianMo).toISOString(),
      })
    entries.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
    const conclusion = staff.filter((item) => isOutcome(item.hanhDong)).at(-1)
    return {
      ...base,
      returnReason: ret.lyDoHoan,
      canAddEvidence: open,
      evidence: entries,
      outcome:
        !open &&
        (row.ketQua === "NguoiMuaThang" || row.ketQua === "NguoiBanThang")
          ? row.ketQua
          : null,
      resolutionReason: open
        ? null
        : (row.lyDoPhanQuyet ?? conclusion?.ghiChu ?? null),
      history: participantHistory(row.thoiGianMo, evidence, staff),
    }
  }

  async addEvidence(
    seller: bigint,
    store: bigint,
    caseId: string,
    input: SellerEvidenceInput
  ): Promise<Evidence> {
    const key = storeDispute(store, caseId)
    // Mã tranh chấp đọc ngoài giao dịch để chuyển bằng chứng tạm vào anha/ho-so/<TC…>.
    const dispute = await this.db.tranhChap.findFirst({
      where: {
        ...key,
        hoanHang: { donHangRieng: { cuaHang: { idNguoiBan: seller } } },
      },
      select: { maTranhChap: true },
    })
    const moves = dispute?.maTranhChap
      ? evidenceMoves(dispute.maTranhChap, input.evidenceUrls)
      : []
    return this.media.commit(seller, moves, (resolve) =>
      this.appendEvidence(
        seller,
        store,
        key,
        input,
        (input.evidenceUrls ?? []).map((url) => resolve(url))
      )
    )
  }

  private appendEvidence(
    seller: bigint,
    store: bigint,
    key: ReturnType<typeof storeDispute>,
    input: SellerEvidenceInput,
    urls: string[]
  ): Promise<Evidence> {
    return this.db.$transaction(async (tx) => {
      await findOwnedStore(tx, store, seller)
      const exists = await tx.tranhChap.count({ where: key })
      if (!exists) notFound()
      const now = new Date()
      // Cập nhật có điều kiện khóa hàng tranh chấp (cùng cách shop-support): tranh chấp
      // vừa phán quyết trả 409 và các lần bổ sung đồng thời được xếp hàng nên tổng URL
      // đếm sau khóa luôn chính xác.
      const locked = await tx.tranhChap.updateMany({
        where: { ...key, trangThaiTranhChap: "ChoXuLy" },
        data: { updatedAt: now },
      })
      if (locked.count !== 1)
        throw new ConflictException({
          code: "CASE_CLOSED",
          message: "Tranh chấp đã phán quyết, không thể bổ sung",
        })
      const existing = await tx.bangChungHoSo.findMany({
        where: key,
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
          ...key,
          idNguoiGui: seller,
          benGui: "CuaHang",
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
}
