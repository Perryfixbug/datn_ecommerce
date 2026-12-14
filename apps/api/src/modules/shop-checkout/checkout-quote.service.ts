import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import type {
  CheckoutListStoreVouchersResponse,
  CheckoutPreviewBody,
  CheckoutPreviewResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { addressCodes } from "../buyer-account/buyer-locations.js"
import { QUOTE_TTL_MS, addMs } from "../shop-orders/order-transitions.js"
import { money, vnd } from "../shop-orders/order-values.js"
import {
  ShippingFeeService,
  type ShippingAddress,
  type ShippingLine,
} from "../shipping/shipping-fee.service.js"
import {
  unitPriceFor,
  voucherDiscount,
  voucherProblem,
  type VoucherProblem,
} from "./checkout-pricing.js"
import { VnpayConfigService } from "./vnpay-config.service.js"

type Db = PrismaService | Prisma.TransactionClient
export type CheckoutQuote = z.infer<typeof CheckoutPreviewResponse>
export type PreviewInput = z.infer<typeof CheckoutPreviewBody>
type VoucherOption = z.infer<
  typeof CheckoutListStoreVouchersResponse
>["items"][number]

/** Dòng nguồn lưu ở PhienThanhToan.dongNguon. */
export type SourceLine = {
  cartItemId: string | null
  productId: string
  variantId: string
  quantity: number
}

export type QuoteSession = {
  idPhien: string
  idNguoiMua: bigint
  nguon: "GioHang" | "MuaNgay"
  dongNguon: SourceLine[]
  idDiaChi: bigint | null
  voucherTheoCuaHang: Record<string, string>
  baoGia: CheckoutQuote
  hetHanLuc: Date
  idDonHang: bigint | null
}

const MAX_ID = 9223372036854775807n

function id(value: string) {
  const parsed = BigInt(value)
  if (parsed < 1n || parsed > MAX_ID)
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: "ID vượt miền bigint",
    })
  return parsed
}

function fail(
  status: 404 | 409,
  code: string,
  message: string,
  details?: { field: string; code: string; message: string }[]
): never {
  const body = { error: { code, message, ...(details ? { details } : {}) } }
  throw status === 404
    ? new NotFoundException(body)
    : new ConflictException(body)
}

function checkoutNotFound(): never {
  fail(404, "NOT_FOUND", "Không tìm thấy báo giá")
}

const VOUCHER_MESSAGES: Record<
  VoucherProblem | "VOUCHER_MIN_ORDER_NOT_MET",
  string
> = {
  VOUCHER_NOT_STARTED: "Voucher chưa đến thời gian áp dụng",
  VOUCHER_ENDED: "Voucher đã kết thúc",
  VOUCHER_USED_UP: "Voucher đã hết lượt",
  VOUCHER_ALREADY_USED: "Bạn đã dùng voucher này",
  VOUCHER_MIN_ORDER_NOT_MET: "Đơn shop chưa đạt giá trị tối thiểu của voucher",
}

const variantInclude = {
  sanPham: {
    select: {
      idSanPham: true,
      idCuaHang: true,
      tenSanPham: true,
      anh: true,
      trangThai: true,
      deletedAt: true,
      moderationStatus: true,
      cuaHang: {
        select: {
          idCuaHang: true,
          tenShop: true,
          trangThai: true,
          trangThaiXacMinh: true,
          tinh: true,
          xa: true,
          diaChiChiTiet: true,
        },
      },
    },
  },
} satisfies Prisma.BienTheInclude

const voucherSelect = {
  idVoucher: true,
  idCuaHang: true,
  code: true,
  tenVoucher: true,
  loaiGiam: true,
  giaTri: true,
  giamToiDa: true,
  donToiThieu: true,
  soLuong: true,
  batDau: true,
  ketThuc: true,
  trangThai: true,
  thoiGianKetThucSom: true,
} satisfies Prisma.VoucherSelect

type VoucherRow = Prisma.VoucherGetPayload<{ select: typeof voucherSelect }>

function sellable(
  row: Prisma.BienTheGetPayload<{ include: typeof variantInclude }>
) {
  const product = row.sanPham
  return (
    row.deletedAt === null &&
    product.deletedAt === null &&
    product.trangThai === "Hien" &&
    product.moderationStatus !== "TuChoi" &&
    product.cuaHang.trangThai === "HoatDong" &&
    product.cuaHang.trangThaiXacMinh === "DaXacMinh"
  )
}

function discountTerms(voucher: VoucherRow) {
  return {
    discountType: voucher.loaiGiam as "SoTien" | "PhanTram",
    discountValue: vnd(voucher.giaTri).toString(),
    maxDiscount:
      voucher.giamToiDa === null ? null : money(vnd(voucher.giamToiDa)),
    minOrderValue: money(vnd(voucher.donToiThieu)),
  }
}

/** Các trường tiền và dòng quyết định báo giá; đổi tên hiển thị không coi là đổi báo giá. */
export function quoteFingerprint(quote: CheckoutQuote) {
  return JSON.stringify({
    address: quote.address?.addressId ?? null,
    groups: quote.groups.map((group) => ({
      storeId: group.storeId,
      voucher: group.voucher?.voucherId ?? null,
      subtotal: group.subtotal,
      shippingFee: group.shippingFee,
      discount: group.discount,
      total: group.total,
      items: group.items.map((item) => [
        item.variantId,
        item.quantity,
        item.unitPrice,
      ]),
    })),
    total: quote.total,
  })
}

@Injectable()
export class CheckoutQuoteService {
  constructor(
    private readonly db: PrismaService,
    private readonly vnpay: VnpayConfigService,
    private readonly shipping: ShippingFeeService
  ) {}

  /** Báo giá hiện tại; voucher không còn áp được bị gỡ khỏi nhóm (dropped). */
  async build(
    db: Db,
    buyerId: bigint,
    checkoutId: string,
    source: SourceLine[],
    addressId: bigint | null,
    vouchers: Record<string, string>,
    now: Date,
    fieldFor: (index: number) => string
  ) {
    // Chưa chọn địa chỉ: báo giá chỉ gồm tiền hàng và giảm giá; phí giao và
    // tổng để trống cho tới khi chọn địa chỉ (không gọi GHN).
    const address =
      addressId === null
        ? null
        : await db.diaChi.findFirst({
            where: { idDiaChi: addressId, idNguoiMua: buyerId },
          })
    if (addressId !== null && !address)
      fail(404, "NOT_FOUND", "Không tìm thấy địa chỉ", [
        {
          field: "addressId",
          code: "NOT_FOUND",
          message: "Địa chỉ không thuộc người mua",
        },
      ])
    const codes = address
      ? addressCodes(address.tinh, address.xa)
      : { provinceCode: null, wardCode: null }

    const variants = await db.bienThe.findMany({
      where: { idBienThe: { in: source.map((line) => id(line.variantId)) } },
      include: variantInclude,
    })
    const byId = new Map(variants.map((row) => [row.idBienThe.toString(), row]))
    const groups = new Map<string, CheckoutQuote["groups"][number]>()
    // Đầu vào tính phí GHN theo đơn shop: địa chỉ cửa hàng và kiện hàng.
    const parcels = new Map<
      string,
      { from: ShippingAddress; lines: ShippingLine[] }
    >()
    for (const [index, line] of source.entries()) {
      const variant = byId.get(line.variantId)
      if (!variant || variant.idSanPham.toString() !== line.productId)
        fail(404, "NOT_FOUND", "Không tìm thấy sản phẩm hoặc biến thể", [
          {
            field: fieldFor(index),
            code: "NOT_FOUND",
            message: "Biến thể không tồn tại",
          },
        ])
      if (!sellable(variant))
        fail(409, "ITEM_UNAVAILABLE", "Sản phẩm không còn bán", [
          {
            field: fieldFor(index),
            code: "ITEM_UNAVAILABLE",
            message: "Sản phẩm không còn bán",
          },
        ])
      if (variant.tonKho < line.quantity)
        fail(409, "OUT_OF_STOCK", "Số lượng vượt tồn kho", [
          {
            field: fieldFor(index),
            code: "OUT_OF_STOCK",
            message: `Chỉ còn ${variant.tonKho} sản phẩm`,
          },
        ])
      const store = variant.sanPham.cuaHang
      const storeKey = store.idCuaHang.toString()
      const retail = vnd(variant.gia)
      const price = unitPriceFor(retail, variant.wholesaleTiers, line.quantity)
      const group = groups.get(storeKey) ?? {
        storeId: storeKey,
        storeName: store.tenShop,
        items: [],
        subtotal: "0",
        shippingFee: "0",
        voucher: null,
        discount: "0",
        total: "0",
      }
      group.items.push({
        cartItemId: line.cartItemId,
        productId: line.productId,
        variantId: line.variantId,
        productName: variant.sanPham.tenSanPham,
        variantName: variant.tenBienThe,
        imageUrl: variant.anh ?? variant.sanPham.anh ?? null,
        quantity: line.quantity,
        retailPrice: money(retail),
        unitPrice: money(price.unitPrice),
        wholesaleApplied: price.wholesaleApplied,
        lineTotal: money(price.unitPrice * BigInt(line.quantity)),
      })
      groups.set(storeKey, group)
      const parcel = parcels.get(storeKey) ?? {
        from: {
          province: store.tinh,
          ward: store.xa,
          detail: store.diaChiChiTiet,
        },
        lines: [],
      }
      parcel.lines.push({
        name: variant.sanPham.tenSanPham,
        quantity: line.quantity,
        weightGrams: variant.khoiLuong,
        lengthCm: variant.chieuDai,
        widthCm: variant.chieuRong,
        heightCm: variant.chieuCao,
        value: price.unitPrice * BigInt(line.quantity),
      })
      parcels.set(storeKey, parcel)
    }

    // Phí GHN từng đơn shop (song song); GHN lỗi → 503 SHIPPING_UNAVAILABLE,
    // không có báo giá nên không đặt được (client báo thử lại).
    // Chưa chọn địa chỉ thì chưa tính phí: fees rỗng, phí/tổng để trống.
    const fees = address
      ? new Map(
          await Promise.all(
            [...parcels].map(async ([storeKey, parcel]) => {
              const destination: ShippingAddress = {
                province: address.tinh,
                ward: address.xa,
                detail: address.diaChiChiTiet,
              }
              return [
                storeKey,
                await this.shipping.quote(
                  parcel.from,
                  destination,
                  parcel.lines
                ),
              ] as const
            })
          )
        )
      : null

    const kept: Record<string, string> = {}
    const dropped: string[] = []
    let subtotal = 0n
    let shippingFee = 0n
    let discount = 0n
    for (const group of groups.values()) {
      const groupSubtotal = group.items.reduce(
        (sum, item) => sum + BigInt(item.lineTotal),
        0n
      )
      const fee = fees ? (fees.get(group.storeId) ?? 0n) : null
      let groupDiscount = 0n
      const voucherId = vouchers[group.storeId]
      if (voucherId) {
        const voucher = await this.voucherCheck(
          db,
          buyerId,
          BigInt(group.storeId),
          { idVoucher: BigInt(voucherId) },
          groupSubtotal,
          now
        )
        if (voucher.problem) dropped.push(group.storeId)
        else {
          kept[group.storeId] = voucherId
          groupDiscount = voucherDiscount(voucher.row, groupSubtotal)
          group.voucher = {
            voucherId,
            code: voucher.row.code ?? "",
            name: voucher.row.tenVoucher,
            ...discountTerms(voucher.row),
          }
        }
      }
      group.subtotal = money(groupSubtotal)
      group.shippingFee = fee === null ? null : money(fee)
      group.discount = money(groupDiscount)
      group.total =
        fee === null ? null : money(groupSubtotal + fee - groupDiscount)
      subtotal += groupSubtotal
      if (fee !== null) shippingFee += fee
      discount += groupDiscount
    }
    // Chưa có địa chỉ (fees null) thì phí giao và tổng để trống (chưa tính).
    const hasShipping = fees !== null
    const total = hasShipping ? subtotal + shippingFee - discount : null

    const wallet = await db.viDienTu.findUnique({
      where: { idNguoiDung: buyerId },
      select: { soDu: true, trangThai: true, maPinHash: true },
    })
    const balance = wallet ? vnd(wallet.soDu) : 0n
    // Ví phải có mã PIN mới dùng để thanh toán được.
    const walletPinSet = Boolean(wallet?.maPinHash)
    // Chưa chọn địa chỉ (total null) thì chưa đặt được: không có phương thức nào.
    const methods: CheckoutQuote["methods"] = []
    if (total !== null) {
      methods.push("COD")
      if (this.vnpay.get()) methods.push("QR")
      if (wallet?.trangThai === "HoatDong" && walletPinSet && balance >= total)
        methods.push("Vi")
    }

    const quote: CheckoutQuote = {
      checkoutId,
      expiresAt: addMs(now, QUOTE_TTL_MS).toISOString(),
      address: address
        ? {
            addressId: address.idDiaChi.toString(),
            recipientName: address.nguoiNhan,
            phone: address.soDienThoai,
            address: [address.diaChiChiTiet, address.xa, address.tinh]
              .filter(Boolean)
              .join(", "),
            provinceCode: codes.provinceCode ?? "00",
            wardCode: codes.wardCode ?? "00000",
          }
        : null,
      groups: [...groups.values()],
      subtotal: money(subtotal),
      shippingFee: hasShipping ? money(shippingFee) : null,
      discount: money(discount),
      total: total === null ? null : money(total),
      methods,
      walletBalance: money(balance),
      walletPinSet,
    }
    return { quote, vouchers: kept, dropped, wallet }
  }

  /** Voucher của gian hàng và lỗi khả dụng; 404 nếu không tồn tại trong gian hàng. */
  async voucherCheck(
    db: Db,
    buyerId: bigint,
    storeId: bigint,
    where: { idVoucher: bigint } | { code: string },
    subtotal: bigint,
    now: Date
  ) {
    const row = await db.voucher.findFirst({
      where: { idCuaHang: storeId, ...where },
      select: voucherSelect,
    })
    if (!row) fail(404, "NOT_FOUND", "Không tìm thấy voucher của gian hàng")
    const [usedCount, usedByBuyer] = await Promise.all([
      db.luotDungVoucher.count({ where: { idVoucher: row.idVoucher } }),
      db.luotDungVoucher.findUnique({
        where: {
          idVoucher_idNguoiMua: {
            idVoucher: row.idVoucher,
            idNguoiMua: buyerId,
          },
        },
        select: { idVoucher: true },
      }),
    ])
    let problem: VoucherProblem | "VOUCHER_MIN_ORDER_NOT_MET" | null =
      voucherProblem(
        { ...row, usedCount, usedByBuyer: Boolean(usedByBuyer) },
        now
      )
    if (!problem && subtotal < vnd(row.donToiThieu))
      problem = "VOUCHER_MIN_ORDER_NOT_MET"
    return { row, problem, usedCount, usedByBuyer: Boolean(usedByBuyer) }
  }

  async load(db: Db, buyerId: bigint, checkoutId: string) {
    const row = await db.phienThanhToan.findFirst({
      where: { idPhien: checkoutId, idNguoiMua: buyerId },
    })
    // Phiên chưa chọn địa chỉ (idDiaChi null) vẫn hợp lệ: cho áp voucher, xem
    // tiền hàng trước; chỉ chặn khi không có phiên.
    if (!row) checkoutNotFound()
    return {
      idPhien: row.idPhien,
      idNguoiMua: row.idNguoiMua,
      nguon: row.nguon as QuoteSession["nguon"],
      dongNguon: row.dongNguon as SourceLine[],
      idDiaChi: row.idDiaChi,
      voucherTheoCuaHang: row.voucherTheoCuaHang as Record<string, string>,
      baoGia: row.baoGia as CheckoutQuote,
      hetHanLuc: row.hetHanLuc,
      idDonHang: row.idDonHang,
    } satisfies QuoteSession
  }

  /** Phiên còn mở để sửa: chưa đặt và chưa hết hạn. */
  private async editable(buyerId: bigint, checkoutId: string, now: Date) {
    const session = await this.load(this.db, buyerId, checkoutId)
    if (session.idDonHang !== null)
      fail(409, "CHECKOUT_ALREADY_PLACED", "Báo giá đã được đặt thành đơn")
    if (now >= session.hetHanLuc)
      fail(
        409,
        "CHECKOUT_EXPIRED",
        "Báo giá đã hết hạn, vui lòng tạo báo giá mới"
      )
    return session
  }

  fieldFor(session: Pick<QuoteSession, "nguon">) {
    return (index: number) =>
      session.nguon === "GioHang" ? `cartItemIds[${index}]` : "buyNow.quantity"
  }

  /** Tính lại và lưu báo giá của phiên; cấp hạn mới 15 phút. */
  async recalculate(
    db: Db,
    session: QuoteSession,
    changes: { addressId?: bigint; vouchers?: Record<string, string> },
    now: Date
  ) {
    const addressId = changes.addressId ?? session.idDiaChi
    const result = await this.build(
      db,
      session.idNguoiMua,
      session.idPhien,
      session.dongNguon,
      addressId,
      changes.vouchers ?? session.voucherTheoCuaHang,
      now,
      this.fieldFor(session)
    )
    await db.phienThanhToan.update({
      where: { idPhien: session.idPhien },
      data: {
        idDiaChi: addressId,
        voucherTheoCuaHang: result.vouchers,
        baoGia: result.quote,
        hetHanLuc: addMs(now, QUOTE_TTL_MS),
        updatedAt: now,
      },
    })
    return result
  }

  async preview(buyerId: bigint, input: PreviewInput, now = new Date()) {
    let source: SourceLine[]
    let nguon: QuoteSession["nguon"]
    if ("cartItemIds" in input) {
      if (new Set(input.cartItemIds).size !== input.cartItemIds.length)
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "cartItemIds không được trùng nhau",
        })
      const ids = input.cartItemIds.map(id)
      const cart = await this.db.chiTietGioHang.findMany({
        where: { idNguoiMua: buyerId, idBienThe: { in: ids } },
        include: { bienThe: { select: { idSanPham: true } } },
      })
      const byVariant = new Map(
        cart.map((row) => [row.idBienThe.toString(), row])
      )
      source = input.cartItemIds.map((itemId, index) => {
        const row = byVariant.get(BigInt(itemId).toString())
        if (!row)
          fail(404, "NOT_FOUND", "Không tìm thấy dòng giỏ", [
            {
              field: `cartItemIds[${index}]`,
              code: "NOT_FOUND",
              message: "Dòng giỏ không thuộc người mua",
            },
          ])
        return {
          cartItemId: row.idBienThe.toString(),
          productId: row.bienThe.idSanPham.toString(),
          variantId: row.idBienThe.toString(),
          quantity: row.soLuong,
        }
      })
      nguon = "GioHang"
    } else {
      source = [
        {
          cartItemId: null,
          productId: id(input.buyNow.productId).toString(),
          variantId: id(input.buyNow.variantId).toString(),
          quantity: input.buyNow.quantity,
        },
      ]
      nguon = "MuaNgay"
    }
    const checkoutId = randomBytes(24).toString("base64url")
    const addressId = input.addressId ? id(input.addressId) : null
    const result = await this.build(
      this.db,
      buyerId,
      checkoutId,
      source,
      addressId,
      {},
      now,
      this.fieldFor({ nguon })
    )
    await this.db.phienThanhToan.create({
      data: {
        idPhien: checkoutId,
        idNguoiMua: buyerId,
        nguon,
        dongNguon: source,
        idDiaChi: addressId,
        voucherTheoCuaHang: {},
        baoGia: result.quote,
        hetHanLuc: addMs(now, QUOTE_TTL_MS),
        createdAt: now,
        updatedAt: now,
      },
    })
    return result.quote
  }

  async selectAddress(
    buyerId: bigint,
    checkoutId: string,
    addressId: string,
    now = new Date()
  ) {
    const session = await this.editable(buyerId, checkoutId, now)
    const result = await this.recalculate(
      this.db,
      session,
      { addressId: id(addressId) },
      now
    )
    return result.quote
  }

  private storeInQuote(session: QuoteSession, storeId: bigint) {
    if (
      !session.baoGia.groups.some(
        (group) => group.storeId === storeId.toString()
      )
    )
      fail(404, "NOT_FOUND", "Gian hàng không có trong báo giá")
  }

  async listVouchers(
    buyerId: bigint,
    checkoutId: string,
    storeId: bigint,
    now = new Date()
  ): Promise<{ items: VoucherOption[] }> {
    const session = await this.editable(buyerId, checkoutId, now)
    this.storeInQuote(session, storeId)
    const group = session.baoGia.groups.find(
      (item) => item.storeId === storeId.toString()
    )
    const subtotal = BigInt(group?.subtotal ?? "0")
    const rows = await this.db.voucher.findMany({
      where: {
        idCuaHang: storeId,
        trangThai: "DangChay",
        code: { not: null },
        batDau: { lte: now },
        ketThuc: { gt: now },
        OR: [{ thoiGianKetThucSom: null }, { thoiGianKetThucSom: { gt: now } }],
      },
      select: voucherSelect,
      orderBy: [{ ketThuc: "asc" }, { idVoucher: "asc" }],
    })
    const items: VoucherOption[] = []
    for (const row of rows) {
      const used = await this.db.luotDungVoucher.count({
        where: { idVoucher: row.idVoucher },
      })
      if (used >= row.soLuong) continue
      const mine = await this.db.luotDungVoucher.findUnique({
        where: {
          idVoucher_idNguoiMua: {
            idVoucher: row.idVoucher,
            idNguoiMua: buyerId,
          },
        },
        select: { idVoucher: true },
      })
      const ineligibleReason = mine
        ? ("DaSuDung" as const)
        : subtotal < vnd(row.donToiThieu)
          ? ("ChuaDatDonToiThieu" as const)
          : null
      items.push({
        voucherId: row.idVoucher.toString(),
        code: row.code ?? "",
        name: row.tenVoucher,
        ...discountTerms(row),
        endsAt: (row.thoiGianKetThucSom && row.thoiGianKetThucSom < row.ketThuc
          ? row.thoiGianKetThucSom
          : row.ketThuc
        ).toISOString(),
        eligible: ineligibleReason === null,
        ineligibleReason,
        estimatedDiscount: money(
          ineligibleReason === null ? voucherDiscount(row, subtotal) : 0n
        ),
        applied:
          session.voucherTheoCuaHang[storeId.toString()] ===
          row.idVoucher.toString(),
      })
    }
    return { items }
  }

  async applyVoucher(
    buyerId: bigint,
    checkoutId: string,
    input: { storeId: string; code: string },
    now = new Date()
  ) {
    const session = await this.editable(buyerId, checkoutId, now)
    const storeId = id(input.storeId)
    this.storeInQuote(session, storeId)
    const group = session.baoGia.groups.find(
      (item) => item.storeId === storeId.toString()
    )
    // Kiểm tra trên subtotal tính lại để không dựa vào báo giá cũ.
    const fresh = await this.build(
      this.db,
      buyerId,
      session.idPhien,
      session.dongNguon,
      session.idDiaChi,
      {},
      now,
      this.fieldFor(session)
    )
    const freshGroup = fresh.quote.groups.find(
      (item) => item.storeId === storeId.toString()
    )
    const subtotal = BigInt(freshGroup?.subtotal ?? group?.subtotal ?? "0")
    const check = await this.voucherCheck(
      this.db,
      buyerId,
      storeId,
      { code: input.code.toUpperCase() },
      subtotal,
      now
    )
    if (check.problem) fail(409, check.problem, VOUCHER_MESSAGES[check.problem])
    const result = await this.recalculate(
      this.db,
      session,
      {
        vouchers: {
          ...session.voucherTheoCuaHang,
          [storeId.toString()]: check.row.idVoucher.toString(),
        },
      },
      now
    )
    return result.quote
  }

  async removeVoucher(
    buyerId: bigint,
    checkoutId: string,
    storeId: bigint,
    now = new Date()
  ) {
    const session = await this.editable(buyerId, checkoutId, now)
    this.storeInQuote(session, storeId)
    const vouchers = { ...session.voucherTheoCuaHang }
    delete vouchers[storeId.toString()]
    const result = await this.recalculate(this.db, session, { vouchers }, now)
    return result.quote
  }
}
