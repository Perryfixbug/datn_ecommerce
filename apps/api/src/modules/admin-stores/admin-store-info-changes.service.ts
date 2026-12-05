import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import type { z } from "zod"
import {
  StoresApproveStoreInfoChangeResponse,
  StoresListStoreInfoChangesQueryParams,
  StoresListStoreInfoChangesResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { storeId } from "../../common/store-id.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"

type Db = PrismaService | Prisma.TransactionClient
export type InfoChangeQuery = z.infer<
  typeof StoresListStoreInfoChangesQueryParams
>

const changeInclude = {
  cuaHang: {
    select: {
      idCuaHang: true,
      maShop: true,
      tenShop: true,
      soDienThoai: true,
      tinh: true,
      xa: true,
      diaChiChiTiet: true,
    },
  },
} satisfies Prisma.YeuCauDoiCuaHangInclude
type ChangeRow = Prisma.YeuCauDoiCuaHangGetPayload<{
  include: typeof changeInclude
}>

/** Yêu cầu đang chờ: giá trị hiện tại của cửa hàng và giá trị đề nghị. */
function infoChangeReview(row: ChangeRow) {
  const store = row.cuaHang
  return StoresListStoreInfoChangesResponse.shape.items.element.parse({
    changeId: row.idYeuCau.toString(),
    storeId: store.idCuaHang.toString(),
    storeCode: store.maShop,
    current: {
      name: store.tenShop,
      phone: store.soDienThoai,
      province: store.tinh,
      ward: store.xa,
      address: store.diaChiChiTiet,
    },
    requested: {
      name: row.tenShop,
      phone: row.soDienThoai,
      province: row.tinh,
      ward: row.xa,
      address: row.diaChiChiTiet,
    },
    submittedAt: row.thoiGianGui.toISOString(),
  })
}

/**
 * Duyệt yêu cầu đổi tên/SĐT/địa chỉ của cửa hàng đã xác minh. Duyệt chép giá
 * trị đề nghị vào CuaHang (phí giao tự tính theo địa chỉ mới, không gọi hãng
 * vận chuyển); từ chối giữ nguyên cửa hàng. Cả hai đều ghi audit và báo người bán.
 */
@Injectable()
export class AdminStoreInfoChangesService {
  constructor(
    private readonly db: PrismaService,
    private readonly writer: NotificationWriter
  ) {}

  async list(query: InfoChangeQuery) {
    const where = { trangThai: "ChoDuyet" }
    const [total, rows] = await Promise.all([
      this.db.yeuCauDoiCuaHang.count({ where }),
      this.db.yeuCauDoiCuaHang.findMany({
        where: {
          ...where,
          idYeuCau: query.cursor ? { lt: storeId(query.cursor) } : undefined,
        },
        orderBy: { idYeuCau: "desc" },
        take: query.limit + 1,
        include: changeInclude,
      }),
    ])
    const items = rows.slice(0, query.limit).map(infoChangeReview)
    return {
      items,
      total,
      nextCursor: rows.length > query.limit ? items.at(-1)!.changeId : null,
    }
  }

  /** Yêu cầu đang chờ của một cửa hàng (cho trang chi tiết), null nếu không có. */
  async pending(id: bigint, db: Db = this.db) {
    const row = await db.yeuCauDoiCuaHang.findFirst({
      where: { idCuaHang: id, trangThai: "ChoDuyet" },
      include: changeInclude,
    })
    return row ? infoChangeReview(row) : null
  }

  approve(id: bigint, actorId: bigint) {
    return this.decide(id, actorId, "approval")
  }

  reject(id: bigint, actorId: bigint, reason: string) {
    return this.decide(id, actorId, "rejection", reason.trim())
  }

  private async decide(
    id: bigint,
    actorId: bigint,
    action: "approval" | "rejection",
    reason?: string
  ) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const store = await tx.cuaHang.findUnique({
            where: { idCuaHang: id },
            select: {
              idNguoiBan: true,
              tenShop: true,
              soDienThoai: true,
              tinh: true,
              maTinh: true,
              xa: true,
              diaChiChiTiet: true,
              trangThai: true,
              trangThaiXacMinh: true,
            },
          })
          if (!store)
            throw new NotFoundException({
              code: "NOT_FOUND",
              message: "Không tìm thấy gian hàng",
            })
          const change = await tx.yeuCauDoiCuaHang.findFirst({
            where: { idCuaHang: id, trangThai: "ChoDuyet" },
          })
          if (!change) conflict()
          const now = new Date()
          const nextStatus = action === "approval" ? "DaDuyet" : "TuChoi"
          const decided = await tx.yeuCauDoiCuaHang.updateMany({
            where: { idYeuCau: change.idYeuCau, trangThai: "ChoDuyet" },
            data: {
              trangThai: nextStatus,
              lyDoTuChoi: reason ?? null,
              idNguoiDuyet: actorId,
              thoiGianDuyet: now,
            },
          })
          if (decided.count !== 1) conflict()
          const before = {
            name: store.tenShop,
            phone: store.soDienThoai,
            province: store.tinh,
            ward: store.xa,
            address: store.diaChiChiTiet,
          }
          if (action === "approval")
            await tx.cuaHang.update({
              where: { idCuaHang: id },
              data: {
                ...(change.tenShop ? { tenShop: change.tenShop } : {}),
                ...(change.soDienThoai
                  ? { soDienThoai: change.soDienThoai }
                  : {}),
                ...(change.tinh && change.xa && change.diaChiChiTiet
                  ? {
                      tinh: change.tinh,
                      maTinh: change.maTinh,
                      xa: change.xa,
                      diaChiChiTiet: change.diaChiChiTiet,
                    }
                  : {}),
                updatedAt: now,
              },
            })
          await tx.auditLog.create({
            data: {
              id: randomUUID(),
              resourceType: "store",
              resourceId: id,
              actorId,
              action:
                action === "approval"
                  ? "infoChangeApproval"
                  : "infoChangeRejection",
              previousStatus: "ChoDuyet",
              nextStatus,
              reason,
              metadata: {
                changeId: change.idYeuCau.toString(),
                before,
                requested: {
                  name: change.tenShop,
                  phone: change.soDienThoai,
                  province: change.tinh,
                  ward: change.xa,
                  address: change.diaChiChiTiet,
                },
              },
              createdAt: now,
            },
          })
          await this.writer.notify(
            {
              userId: store.idNguoiBan,
              type: "HeThong",
              title:
                action === "approval"
                  ? "Đã duyệt đổi thông tin gian hàng"
                  : "Yêu cầu đổi thông tin gian hàng bị từ chối",
              content:
                action === "approval"
                  ? `Thông tin mới của gian hàng ${change.tenShop ?? store.tenShop} đã được áp dụng.`
                  : `Gian hàng ${store.tenShop} giữ nguyên thông tin cũ: ${reason}`,
              target: { kind: "store", id: id.toString() },
              storeId: id,
              sentAt: now,
            },
            tx
          )
          return StoresApproveStoreInfoChangeResponse.parse({
            storeId: id.toString(),
            sellerId: store.idNguoiBan.toString(),
            status: store.trangThai,
            verificationStatus: store.trangThaiXacMinh,
            updatedAt: now.toISOString(),
          })
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
      )
        conflict()
      throw error
    }
  }
}

function conflict(): never {
  throw new ConflictException({
    code: "NO_PENDING_CHANGE",
    message: "Không có yêu cầu đổi thông tin đang chờ duyệt; vui lòng tải lại",
  })
}
