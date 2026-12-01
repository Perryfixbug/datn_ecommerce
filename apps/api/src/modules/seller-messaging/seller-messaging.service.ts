import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import type {
  SellerAutoReplyGetAutoReplyResponse,
  SellerConversationsListSellerConversationsQueryParams,
  SellerConversationsListSellerConversationsResponse,
  SellerConversationsListSellerMessagesQueryParams,
  SellerConversationsListSellerMessagesResponse,
  SellerConversationsMarkSellerConversationReadResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { findOwnedStore } from "../seller-account/seller-store-access.js"
import { nextMessageId } from "../shop-messaging/message-id.js"
import { ResponseRateService } from "../shop-messaging/response-rate.service.js"

export type SellerConversationQuery = z.infer<
  typeof SellerConversationsListSellerConversationsQueryParams
>
export type SellerMessageQuery = z.infer<
  typeof SellerConversationsListSellerMessagesQueryParams
>
export type AutoReplyInput = { enabled: boolean; message?: string }
type ConversationPage = z.infer<
  typeof SellerConversationsListSellerConversationsResponse
>
type Conversation = ConversationPage["items"][number]
type MessagePage = z.infer<typeof SellerConversationsListSellerMessagesResponse>
type Message = MessagePage["items"][number]
type AutoReply = z.infer<typeof SellerAutoReplyGetAutoReplyResponse>
type Tx = Prisma.TransactionClient
type Key = { idNguoiMua: bigint; idCuaHang: bigint }

const MAX_ID = 9223372036854775807n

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

// ConversationId = buyerId:storeId; hội thoại của gian hàng khác trả 404, không lộ sự tồn tại.
function storeConversation(store: bigint, value: string): Key {
  const [buyer, owner] = value.split(":")
  const idNguoiMua = bigintId(buyer!, "conversationId")
  const idCuaHang = bigintId(owner!, "conversationId")
  if (idCuaHang !== store) notFound()
  return { idNguoiMua, idCuaHang }
}

// Tin chưa đọc của gian hàng là tin người mua gửi mà shop chưa đọc.
const unreadFromBuyer = {
  danhSachTinNhan: { some: { benGui: "NguoiMua", daDoc: false } },
} satisfies Prisma.CuocTroChuyenWhereInput

const conversationInclude = {
  nguoiMua: {
    select: { anhDaiDien: true, nguoiDung: { select: { hoTen: true } } },
  },
  danhSachTinNhan: {
    orderBy: [{ thoiGian: "desc" }, { idTinNhan: "desc" }],
    take: 1,
    select: { noiDung: true, benGui: true, thoiGian: true },
  },
  _count: {
    select: {
      danhSachTinNhan: { where: { benGui: "NguoiMua", daDoc: false } },
    },
  },
} satisfies Prisma.CuocTroChuyenInclude
type ConversationRow = Prisma.CuocTroChuyenGetPayload<{
  include: typeof conversationInclude
}>

function conversationView(row: ConversationRow): Conversation {
  const last = row.danhSachTinNhan[0]
  return {
    conversationId: `${row.idNguoiMua}:${row.idCuaHang}`,
    buyer: {
      name: row.nguoiMua.nguoiDung.hoTen,
      avatarUrl: row.nguoiMua.anhDaiDien ?? null,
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

function autoReplyView(
  store: bigint,
  row: { batTuDong: boolean; noiDung: string | null; updatedAt: Date } | null
): AutoReply {
  return {
    storeId: store.toString(),
    enabled: row?.batTuDong ?? false,
    message: row?.noiDung ?? null,
    updatedAt: row?.updatedAt.toISOString() ?? null,
  }
}

const autoReplySelect = {
  batTuDong: true,
  noiDung: true,
  updatedAt: true,
} satisfies Prisma.CauHinhTraLoiTuDongSelect

@Injectable()
export class SellerMessagingService {
  constructor(
    private readonly db: PrismaService,
    private readonly rates: ResponseRateService
  ) {}

  async list(
    seller: bigint,
    store: bigint,
    query: SellerConversationQuery
  ): Promise<ConversationPage> {
    let cursor: { at: Date; buyer: bigint } | null = null
    if (query.cursor) {
      const [at, conversation] = query.cursor.split("|")
      const [buyer] = conversation!.split(":")
      cursor = { at: new Date(at!), buyer: bigintId(buyer!, "cursor") }
      if (Number.isNaN(cursor.at.getTime()))
        throw new BadRequestException({
          code: "VALIDATION_ERROR",
          message: "Cursor không hợp lệ",
        })
    }
    // Ẩn hội thoại người mua vừa mở nhưng chưa có tin nào.
    const where: Prisma.CuocTroChuyenWhereInput = {
      idCuaHang: store,
      thoiGianTinCuoi: { not: null },
      AND: [
        { danhSachTinNhan: { some: {} } },
        ...(query.unread === true ? [unreadFromBuyer] : []),
      ],
      OR: cursor
        ? [
            { thoiGianTinCuoi: { lt: cursor.at } },
            { thoiGianTinCuoi: cursor.at, idNguoiMua: { lt: cursor.buyer } },
          ]
        : undefined,
    }
    const page = await this.db.$transaction(
      async (tx) => {
        await findOwnedStore(tx, store, seller)
        const [rows, unreadConversationCount] = await Promise.all([
          tx.cuocTroChuyen.findMany({
            where,
            orderBy: [{ thoiGianTinCuoi: "desc" }, { idNguoiMua: "desc" }],
            take: query.limit + 1,
            include: conversationInclude,
          }),
          tx.cuocTroChuyen.count({
            where: { idCuaHang: store, ...unreadFromBuyer },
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
    // R-02 qua provider công khai của module nhắn tin người mua.
    return { ...page, responseRate: await this.rates.forStore(store) }
  }

  async messages(
    seller: bigint,
    store: bigint,
    conversationId: string,
    query: SellerMessageQuery
  ): Promise<MessagePage> {
    const key = storeConversation(store, conversationId)
    const cursor = query.cursor ? bigintId(query.cursor, "cursor") : null
    return this.db.$transaction(
      async (tx) => {
        await findOwnedStore(tx, store, seller)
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
    seller: bigint,
    store: bigint,
    conversationId: string
  ): Promise<
    z.infer<typeof SellerConversationsMarkSellerConversationReadResponse>
  > {
    const key = storeConversation(store, conversationId)
    return this.db.$transaction(async (tx) => {
      await findOwnedStore(tx, store, seller)
      await this.requireConversation(tx, key)
      const result = await tx.tinNhan.updateMany({
        where: { ...key, benGui: "NguoiMua", daDoc: false },
        data: { daDoc: true },
      })
      return { updatedCount: result.count }
    })
  }

  async send(
    seller: bigint,
    store: bigint,
    conversationId: string,
    content: string
  ): Promise<Message> {
    const key = storeConversation(store, conversationId)
    const text = content.trim()
    return this.db.$transaction(async (tx) => {
      const owned = await findOwnedStore(tx, store, seller)
      await this.requireConversation(tx, key)
      if (owned.trangThai === "BiKhoa")
        throw new ConflictException({
          code: "STORE_LOCKED",
          message: "Gian hàng đang bị khóa, không thể gửi tin",
        })
      const now = new Date()
      const message = await tx.tinNhan.create({
        data: {
          idTinNhan: nextMessageId(now.getTime()),
          ...key,
          noiDung: text,
          thoiGian: now,
          benGui: "CuaHang",
          daDoc: false,
          // Tin người bán tự gửi là tin thật, được tính vào tỷ lệ phản hồi R-02.
          tuDong: false,
        },
        select: messageSelect,
      })
      await tx.cuocTroChuyen.update({
        where: { idNguoiMua_idCuaHang: key },
        data: { thoiGianTinCuoi: now, updatedAt: now },
      })
      return messageView(message)
    })
  }

  async getAutoReply(seller: bigint, store: bigint): Promise<AutoReply> {
    await findOwnedStore(this.db, store, seller)
    const row = await this.db.cauHinhTraLoiTuDong.findUnique({
      where: { idCuaHang: store },
      select: autoReplySelect,
    })
    return autoReplyView(store, row)
  }

  // PUT thay toàn bộ cấu hình; tắt mà không gửi message thì giữ nội dung cũ.
  async setAutoReply(
    seller: bigint,
    store: bigint,
    input: AutoReplyInput
  ): Promise<AutoReply> {
    try {
      return await this.saveAutoReply(seller, store, input)
    } catch (error) {
      // Tạo đồng thời bản ghi đầu tiên: yêu cầu thua cuộc ghi lại như cập nhật.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        return this.saveAutoReply(seller, store, input)
      throw error
    }
  }

  private saveAutoReply(seller: bigint, store: bigint, input: AutoReplyInput) {
    return this.db.$transaction(async (tx) => {
      await findOwnedStore(tx, store, seller)
      const current = await tx.cauHinhTraLoiTuDong.findUnique({
        where: { idCuaHang: store },
        select: autoReplySelect,
      })
      const message = input.message?.trim() ?? current?.noiDung ?? null
      // Gọi lặp cùng dữ liệu không ghi lại nên trả cùng kết quả, kể cả updatedAt.
      if (
        current &&
        current.batTuDong === input.enabled &&
        current.noiDung === message
      )
        return autoReplyView(store, current)
      const data = {
        batTuDong: input.enabled,
        noiDung: message,
        updatedAt: new Date(),
      }
      const row = current
        ? await tx.cauHinhTraLoiTuDong.update({
            where: { idCuaHang: store },
            data,
            select: autoReplySelect,
          })
        : await tx.cauHinhTraLoiTuDong.create({
            data: { idCuaHang: store, ...data },
            select: autoReplySelect,
          })
      return autoReplyView(store, row)
    })
  }

  private async requireConversation(tx: Tx, key: Key) {
    const row = await tx.cuocTroChuyen.findUnique({
      where: { idNguoiMua_idCuaHang: key },
      select: { idCuaHang: true },
    })
    if (!row) notFound()
  }
}
