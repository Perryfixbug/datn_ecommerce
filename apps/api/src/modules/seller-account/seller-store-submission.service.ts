import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { provinceCode } from "../buyer-account/buyer-locations.js"
import { NotificationWriter } from "../shop-notifications/notification-writer.service.js"
import { ownerProfileRequired, readOwnerProfile } from "./owner-profile.js"
import { notifyStoreReviewers } from "./store-review-notifier.js"

@Injectable()
export class SellerStoreSubmissionService {
  constructor(
    private readonly db: PrismaService,
    private readonly writer: NotificationWriter
  ) {}

  async submit(id: bigint, sellerId: bigint) {
    const where = { idCuaHang: id, idNguoiBan: sellerId }
    const store = await this.db.cuaHang.findFirst({
      where,
      select: {
        tenShop: true,
        soDienThoai: true,
        tinh: true,
        xa: true,
        diaChiChiTiet: true,
      },
    })
    if (!store)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy gian hàng",
      })
    if (Object.values(store).some((value) => !value.trim()))
      throw new BadRequestException({
        code: "INCOMPLETE_STORE_PROFILE",
        message: "Cần bổ sung tên, số điện thoại và địa chỉ gian hàng",
      })
    // Hồ sơ chủ (thuế, CCCD hai mặt) là phần bắt buộc của hồ sơ xét duyệt (đặc tả 1.75).
    if (!(await readOwnerProfile(this.db, sellerId)).completed)
      ownerProfileRequired()

    const submittedAt = new Date()
    return this.db.$transaction(async (tx) => {
      const changed = await tx.cuaHang.updateMany({
        where: {
          ...where,
          ...store,
          trangThai: { not: "BiKhoa" },
          trangThaiXacMinh: { in: ["ChuaNop", "TuChoi"] },
        },
        data: {
          trangThaiXacMinh: "ChoDuyet",
          // Ghi mã tỉnh cho bộ lọc provinceCode từ tên tỉnh đã lưu (R-02).
          maTinh: provinceCode(store.tinh),
          lyDoTuChoi: null,
          thoiGianNop: submittedAt,
          thoiGianDuyet: null,
          updatedAt: submittedAt,
        },
      })
      if (!changed.count)
        throw new ConflictException({
          code: "CONFLICT",
          message:
            "Gian hàng vừa thay đổi hoặc không thể gửi hồ sơ ở trạng thái hiện tại",
        })
      await notifyStoreReviewers(
        tx,
        this.writer,
        { id, name: store.tenShop },
        "resubmitted",
        submittedAt
      )
      return {
        storeId: id.toString(),
        verificationStatus: "ChoDuyet" as const,
        submittedAt: submittedAt.toISOString(),
      }
    })
  }
}
