import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  ShopConversationsListConversationsQueryParams,
  ShopConversationsListConversationsResponse,
  ShopConversationsListMessagesQueryParams,
  ShopConversationsListMessagesResponse,
  ShopConversationsMarkConversationReadResponse,
  ShopConversationsOpenConversationResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { requireCode } from "../../common/public-code.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { nextMessageId } from "./message-id.js"

export type ConversationQuery = z.infer<
  typeof ShopConversationsListConversationsQueryParams
>
export type MessageQuery = z.infer<
  typeof ShopConversationsListMessagesQueryParams
>
export type ContactInput = { storeId?: string; productId?: string }
type ConversationPage = z.infer<
  typeof ShopConversationsListConversationsResponse
>
type Conversation = ConversationPage["items"][number]
type Opened = z.infer<typeof ShopConversationsOpenConversationResponse>
type Message = z.infer<
  typeof ShopConversationsListMessagesResponse
>["items"][number]

const MAX_ID = 9223372036854775807n
const DAY_MS = 24 * 60 * 60 * 1000
const publicStore = {
  trangThai: "HoatDong",
  trangThaiXacMinh: "DaXacMinh",
} satisfies Prisma.CuaHangWhereInput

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
    message: "Không tìm thấy hội thoại",
  })
}

// ConversationId = buyerId:storeId; hội thoại của người mua khác trả 404, không lộ sự tồn tại.
function ownConversation(buyerId: bigint, value: string) {
  const [buyer, store] = value.split(":")
  const idNguoiMua = bigintId(buyer!, "conversationId")
  const idCuaHang = bigintId(store!, "conversationId")
  if (idNguoiMua !== buyerId) notFound()
  return { idNguoiMua, idCuaHang }
}

function conversationInclude() {
  return {
    cuaHang: {
      select: { idCuaHang: true, maShop: true, tenShop: true, anh: true },
    },
    danhSachTinNhan: {
      orderBy: [{ thoiGian: "desc" }, { idTinNhan: "desc" }],
      take: 1,
      select: { noiDung: true, benGui: true, thoiGian: true },
    },
    _count: {
      select: {
        danhSachTinNhan: { where: { benGui: "CuaHang", daDoc: false } },
      },
    },
  } satisfies Prisma.CuocTroChuyenInclude
}
type ConversationRow = Prisma.CuocTroChuyenGetPayload<{
  include: ReturnType<typeof conversationInclude>
}>

function conversationView(row: ConversationRow): Conversation {
  const last = row.danhSachTinNhan[0]
  return {
    conversationId: `${row.idNguoiMua}:${row.idCuaHang}`,
    store: {
      storeId: row.cuaHang.idCuaHang.toString(),
      code: requireCode(row.cuaHang.maShop, "gian hàng"),
      name: row.cuaHang.tenShop,
      imageUrl: row.cuaHang.anh,
    },
    lastMessage: last
      ? {
          content: last.noiDung,
          sender: last.benGui as Message["sender"],
          sentAt: last.thoiGian.toISOString(),
        }
      : null,
    unreadCount: row._count.danhSachTinNhan,
  }
}

const messageSelect = {
  idTinNhan: true,
  benGui: true,
  noiDung: true,
  tuDong: true,
  daDoc: true,
  thoiGian: true,
} satisfies Prisma.TinNhanSelect

function messageView(
  row: Prisma.TinNhanGetPayload<{ select: typeof messageSelect }>
): Message {
  return {
    messageId: row.idTinNhan.toString(),
    sender: row.benGui as Message["sender"],
    content: row.noiDung,
    automatic: row.tuDong,
    read: row.daDoc,
    sentAt: row.thoiGian.toISOString(),
  }
}

@Injectable()
export class ShopMessagingService {
  constructor(private readonly db: PrismaService) {}

  async list(
    buyerId: bigint,
    query: ConversationQuery
  ): Promise<ConversationPage> {
    let cursor: { at: Date; storeId: bigint } | null = null
    if (query.cursor) {
      const [at, conversation] = query.cursor.split("|")
      cursor = {
        at: new Date(at!),
        storeId: bigintId(conversation!.split(":")[1]!, "cursor"),
      }
      if (Number.isNaN(cursor.at.getTime()))
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Cursor không hợp lệ",
        })
    }
    const unread = {
      danhSachTinNhan: { some: { benGui: "CuaHang", daDoc: false } },
    } satisfies Prisma.CuocTroChuyenWhereInput
    // thoiGianTinCuoi được ghi khi mở hội thoại và mỗi lần gửi tin, dùng làm khóa sắp xếp.
    const where: Prisma.CuocTroChuyenWhereInput = {
      idNguoiMua: buyerId,
      thoiGianTinCuoi: { not: null },
      ...(query.unread === true ? unread : {}),
      OR: cursor
        ? [
            { thoiGianTinCuoi: { lt: cursor.at } },
            { thoiGianTinCuoi: cursor.at, idCuaHang: { lt: cursor.storeId } },
          ]
        : undefined,
    }
    return this.db.$transaction(
      async (tx) => {
        const [rows, unreadConversationCount] = await Promise.all([
          tx.cuocTroChuyen.findMany({
            where,
            orderBy: [{ thoiGianTinCuoi: "desc" }, { idCuaHang: "desc" }],
            take: query.limit + 1,
            include: conversationInclude(),
          }),
          tx.cuocTroChuyen.count({
            where: { idNguoiMua: buyerId, ...unread },
          }),
        ])
        const last = rows.length > query.limit ? rows[query.limit - 1] : null
        return {
          items: rows.slice(0, query.limit).map(conversationView),
          nextCursor: last
            ? `${last.thoiGianTinCuoi!.toISOString()}|${last.idNguoiMua}:${last.idCuaHang}`
            : null,
          unreadConversationCount,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async open(
    buyerId: bigint,
    input: ContactInput
  ): Promise<{ created: boolean; body: Opened }> {
    let storeId: bigint
    let product: Opened["product"] = null
    if (input.productId) {
      const row = await this.db.sanPham.findFirst({
        where: {
          idSanPham: bigintId(input.productId, "productId"),
          trangThai: "Hien",
          moderationStatus: { not: "TuChoi" },
          deletedAt: null,
          cuaHang: publicStore,
        },
        select: {
          idSanPham: true,
          idCuaHang: true,
          tenSanPham: true,
          anh: true,
          danhSachBienThe: {
            where: { deletedAt: null },
            select: { gia: true },
          },
        },
      })
      if (!row)
        throw new NotFoundException({
          code: "NOT_FOUND",
          message: "Không tìm thấy sản phẩm",
        })
      storeId = row.idCuaHang
      const prices = row.danhSachBienThe.map((variant) => variant.gia)
      const lowest = prices.reduce<Prisma.Decimal | null>(
        (min, price) => (min === null || price.lessThan(min) ? price : min),
        null
      )
      product = {
        productId: row.idSanPham.toString(),
        name: row.tenSanPham,
        imageUrl: row.anh,
        price: lowest ? lowest.toFixed(0) : "0",
      }
    } else {
      const store = await this.db.cuaHang.findFirst({
        where: {
          idCuaHang: bigintId(input.storeId!, "storeId"),
          ...publicStore,
        },
        select: { idCuaHang: true },
      })
      if (!store)
        throw new NotFoundException({
          code: "NOT_FOUND",
          message: "Không tìm thấy gian hàng",
        })
      storeId = store.idCuaHang
    }

    const key = { idNguoiMua: buyerId, idCuaHang: storeId }
    let created = false
    const existing = await this.db.cuocTroChuyen.findUnique({
      where: { idNguoiMua_idCuaHang: key },
      select: { idCuaHang: true },
    })
    if (!existing) {
      const now = new Date()
      try {
        await this.db.cuocTroChuyen.create({
          data: {
            ...key,
            thoiGianTinCuoi: now,
            createdAt: now,
            updatedAt: now,
          },
        })
        created = true
      } catch (error) {
        // Gọi đồng thời: bản ghi đã được tạo bởi yêu cầu khác thì dùng lại.
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== "P2002"
        )
          throw error
      }
    }
    const row = await this.db.cuocTroChuyen.findUnique({
      where: { idNguoiMua_idCuaHang: key },
      include: conversationInclude(),
    })
    if (!row) notFound()
    return { created, body: { conversation: conversationView(row), product } }
  }

  async messages(
    buyerId: bigint,
    conversationId: string,
    query: MessageQuery
  ): Promise<z.infer<typeof ShopConversationsListMessagesResponse>> {
    const key = ownConversation(buyerId, conversationId)
    const cursor = query.cursor ? bigintId(query.cursor, "cursor") : null
    return this.db.$transaction(
      async (tx) => {
        await this.requireConversation(tx, key)
        const rows = await tx.tinNhan.findMany({
          where: {
            ...key,
            ...(cursor !== null ? { idTinNhan: { lt: cursor } } : {}),
          },
          orderBy: { idTinNhan: "desc" },
          take: query.limit + 1,
          select: messageSelect,
        })
        const items = rows.slice(0, query.limit).map(messageView)
        return {
          items,
          nextCursor:
            rows.length > query.limit ? items.at(-1)!.messageId : null,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async markRead(
    buyerId: bigint,
    conversationId: string
  ): Promise<z.infer<typeof ShopConversationsMarkConversationReadResponse>> {
    const key = ownConversation(buyerId, conversationId)
    return this.db.$transaction(async (tx) => {
      await this.requireConversation(tx, key)
      const result = await tx.tinNhan.updateMany({
        where: { ...key, benGui: "CuaHang", daDoc: false },
        data: { daDoc: true },
      })
      return { updatedCount: result.count }
    })
  }

  async send(
    buyerId: bigint,
    conversationId: string,
    content: string
  ): Promise<Message> {
    const key = ownConversation(buyerId, conversationId)
    const text = content.trim()
    return this.db.$transaction(async (tx) => {
      const conversation = await tx.cuocTroChuyen.findUnique({
        where: { idNguoiMua_idCuaHang: key },
        select: {
          cuaHang: {
            select: {
              trangThai: true,
              trangThaiXacMinh: true,
              cauHinhTraLoiTuDong: {
                select: { batTuDong: true, noiDung: true },
              },
            },
          },
        },
      })
      if (!conversation) notFound()
      const store = conversation.cuaHang
      if (
        store.trangThai !== publicStore.trangThai ||
        store.trangThaiXacMinh !== publicStore.trangThaiXacMinh
      )
        throw new ConflictException({
          code: "STORE_UNAVAILABLE",
          message: "Gian hàng bị khóa hoặc không còn hoạt động",
        })

      const now = new Date()
      const message = await tx.tinNhan.create({
        data: {
          idTinNhan: nextMessageId(now.getTime()),
          ...key,
          noiDung: text,
          thoiGian: now,
          benGui: "NguoiMua",
          daDoc: false,
          tuDong: false,
        },
        select: messageSelect,
      })

      // R-23: tối đa một tin tự động mỗi 24 giờ cho mỗi hội thoại. Cập nhật có điều
      // kiện giữ khóa hàng nên hai tin đồng thời không cùng kích hoạt trả lời tự động.
      const autoReply = store.cauHinhTraLoiTuDong
      if (autoReply?.batTuDong && autoReply.noiDung?.trim()) {
        const claimed = await tx.cuocTroChuyen.updateMany({
          where: {
            ...key,
            OR: [
              { thoiGianTuDongCuoi: null },
              { thoiGianTuDongCuoi: { lte: new Date(now.getTime() - DAY_MS) } },
            ],
          },
          data: { thoiGianTuDongCuoi: now },
        })
        if (claimed.count === 1)
          await tx.tinNhan.create({
            data: {
              idTinNhan: nextMessageId(now.getTime()),
              ...key,
              noiDung: autoReply.noiDung.trim(),
              thoiGian: now,
              benGui: "CuaHang",
              daDoc: false,
              tuDong: true,
            },
          })
      }

      await tx.cuocTroChuyen.update({
        where: { idNguoiMua_idCuaHang: key },
        data: { thoiGianTinCuoi: now, updatedAt: now },
      })
      return messageView(message)
    })
  }

  private async requireConversation(
    tx: Prisma.TransactionClient,
    key: { idNguoiMua: bigint; idCuaHang: bigint }
  ) {
    const row = await tx.cuocTroChuyen.findUnique({
      where: { idNguoiMua_idCuaHang: key },
      select: { idCuaHang: true },
    })
    if (!row) notFound()
  }
}
