import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes, randomUUID } from "node:crypto"
import type { z } from "zod"
import {
  StoresListAdminStoresQueryParams,
  StoresListAdminStoresResponse,
  StoresGetAdminStoreResponse,
  StoresApproveAdminStoreResponse,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { StoreOrderClosureService } from "../seller-orders/store-order-closure.service.js"
import { CloudinaryConfigService } from "../media/cloudinary-config.service.js"

import { signNullableDeliveryUrl } from "../../common/cloudinary-url.js"
import { storeId } from "../../common/store-id.js"
import { maskIdNumber } from "../seller-account/owner-profile.js"
import { hasStorePermission } from "./store-permissions.guard.js"
import { AdminStoreInfoChangesService } from "./admin-store-info-changes.service.js"

export type StoreQuery = z.infer<typeof StoresListAdminStoresQueryParams>
export type StoreAction = "approval" | "rejection" | "lock" | "unlock"
const include = {
  nguoiBan: {
    include: { nguoiDung: { select: { hoTen: true, trangThai: true } } },
  },
} satisfies Prisma.CuaHangInclude
type Store = Prisma.CuaHangGetPayload<{ include: typeof include }>

function summary(store: Store) {
  return StoresListAdminStoresResponse.shape.items.element.parse({
    storeId: store.idCuaHang.toString(),
    code: store.maShop,
    name: store.tenShop,
    image: store.anh,
    province: store.tinh,
    ward: store.xa,
    status: store.trangThai,
    sellerId: store.idNguoiBan.toString(),
    sellerName: store.nguoiBan.nguoiDung.hoTen,
    verificationStatus: store.trangThaiXacMinh,
    createdAt: store.createdAt.toISOString(),
  })
}

@Injectable()
export class AdminStoresService {
  constructor(
    private readonly db: PrismaService,
    private readonly closure: StoreOrderClosureService,
    private readonly cloudinary: CloudinaryConfigService,
    private readonly infoChanges: AdminStoreInfoChangesService
  ) {}

  async list(query: StoreQuery) {
    const where: Prisma.CuaHangWhereInput = {
      trangThai: query.status,
      trangThaiXacMinh: query.verificationStatus,
      OR: query.search
        ? [
            { tenShop: { contains: query.search.trim(), mode: "insensitive" } },
            { maShop: { contains: query.search.trim(), mode: "insensitive" } },
          ]
        : undefined,
    }
    return this.db.$transaction(
      async (tx) => {
        const total = await tx.cuaHang.count({ where })
        const rows = await tx.cuaHang.findMany({
          where: {
            ...where,
            idCuaHang: query.cursor ? { lt: storeId(query.cursor) } : undefined,
          },
          orderBy: { idCuaHang: "desc" },
          take: query.limit + 1,
          include,
        })
        const items = rows.slice(0, query.limit).map(summary)
        return {
          items,
          total,
          nextCursor: rows.length > query.limit ? items.at(-1)!.storeId : null,
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    )
  }

  async detail(id: bigint, viewerId: bigint) {
    const [store, viewer, infoChange] = await Promise.all([
      this.db.cuaHang.findUnique({ where: { idCuaHang: id }, include }),
      this.db.nhanVienSan.findUnique({
        where: { idNhanVien: viewerId },
        select: { chucVu: true },
      }),
      this.infoChanges.pending(id),
    ])
    if (!store) this.notFound()
    const seller = store.nguoiBan
    // Ảnh CCCD chỉ cho nhân viên có quyền duyệt; số CCCD luôn che (A-002).
    const reviewer =
      !!viewer && hasStorePermission(viewer.chucVu, "stores.review")
    // Ảnh CCCD Cloudinary riêng tư được ký URL chỉ cho người duyệt.
    const cloudinary = reviewer ? this.cloudinary.get() : null
    return StoresGetAdminStoreResponse.parse({
      ...summary(store),
      description: store.moTa,
      infoChange,
      address: store.diaChiChiTiet,
      phone: store.soDienThoai,
      openedOn: store.ngayMoCuaHang.toISOString().slice(0, 10),
      updatedAt: store.updatedAt.toISOString(),
      verification: {
        taxType: seller.loaiThue,
        companyName: seller.tenDoanhNghiep,
        taxCode: seller.maSoThue,
        idNumberMasked: maskIdNumber(seller.soCCCD),
        idFrontUrl: reviewer
          ? signNullableDeliveryUrl(seller.matTruocCCCD, cloudinary)
          : null,
        idBackUrl: reviewer
          ? signNullableDeliveryUrl(seller.matSauCCCD, cloudinary)
          : null,
        rejectionReason: store.lyDoTuChoi,
        submittedAt: store.thoiGianNop?.toISOString() ?? null,
        reviewedAt: store.thoiGianDuyet?.toISOString() ?? null,
      },
    })
  }

  async change(
    id: bigint,
    actorId: bigint,
    action: StoreAction,
    reason?: string
  ) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const store = await tx.cuaHang.findUnique({
            where: { idCuaHang: id },
            include,
          })
          if (!store) this.notFound()
          const now = new Date()
          const review = action === "approval" || action === "rejection"
          const previousStatus = review
            ? store.trangThaiXacMinh
            : store.trangThai
          const nextStatus =
            action === "approval"
              ? "DaXacMinh"
              : action === "rejection"
                ? "TuChoi"
                : action === "lock"
                  ? "BiKhoa"
                  : "TamDong"
          let changed: { count: number }
          if (review) {
            changed = await tx.cuaHang.updateMany({
              where: {
                idCuaHang: id,
                trangThaiXacMinh: "ChoDuyet",
              },
              data: {
                trangThaiXacMinh: nextStatus,
                lyDoTuChoi: action === "rejection" ? reason?.trim() : null,
                thoiGianDuyet: now,
                updatedAt: now,
              },
            })
          } else {
            changed = await tx.cuaHang.updateMany({
              where: {
                idCuaHang: id,
                trangThai:
                  action === "lock"
                    ? { in: ["HoatDong", "TamDong"] }
                    : "BiKhoa",
                ...(action === "unlock"
                  ? {
                      trangThaiXacMinh: "DaXacMinh",
                      nguoiBan: {
                        nguoiDung: { trangThai: "HoatDong" },
                      },
                    }
                  : {}),
              },
              data: { trangThai: nextStatus, updatedAt: now },
            })
          }
          if (changed.count !== 1) this.conflict()
          // A-006 (R-20): hủy đơn ChoXacNhan/DangChuanBi, trả tồn, hoàn Ví Anhà và báo
          // người mua trong cùng giao dịch khóa; đơn DangGiao tiếp tục.
          if (action === "lock")
            await this.closure.cancelOpenOrders(tx, id, "BiKhoa", now)
          await tx.auditLog.create({
            data: {
              id: randomUUID(),
              resourceType: "store",
              resourceId: id,
              actorId,
              action,
              previousStatus,
              nextStatus,
              reason: reason?.trim(),
              createdAt: now,
            },
          })
          await tx.thongBao.create({
            data: {
              idThongBao:
                randomBytes(8).readBigUInt64BE() & 0x7fffffffffffffffn,
              idNguoiDung: store.idNguoiBan,
              loai: "HeThong",
              tieuDe: "Cập nhật gian hàng",
              noiDung:
                "Gian hàng " +
                store.tenShop +
                ": " +
                previousStatus +
                " -> " +
                nextStatus +
                (reason ? ": " + reason.trim() : ""),
              thoiGianGui: now,
              doiTuongLienQuan: id.toString(),
            },
          })
          return StoresApproveAdminStoreResponse.parse({
            storeId: id.toString(),
            sellerId: store.idNguoiBan.toString(),
            status: review ? store.trangThai : nextStatus,
            verificationStatus: review ? nextStatus : store.trangThaiXacMinh,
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
        this.conflict()
      throw error
    }
  }

  private notFound(): never {
    throw new NotFoundException({
      code: "NOT_FOUND",
      message: "Không tìm thấy gian hàng",
    })
  }
  private conflict(): never {
    throw new ConflictException({
      code: "CONFLICT",
      message:
        "Trạng thái gian hàng hoặc hồ sơ không phù hợp; vui lòng tải lại",
    })
  }
}
