import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { provinceCode } from "../buyer-account/buyer-locations.js"

@Injectable()
export class SellerStoreSubmissionService {
  constructor(private readonly db: PrismaService) {}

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

    const submittedAt = new Date()
    const changed = await this.db.cuaHang.updateMany({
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

    return {
      storeId: id.toString(),
      verificationStatus: "ChoDuyet" as const,
      submittedAt: submittedAt.toISOString(),
    }
  }
}
