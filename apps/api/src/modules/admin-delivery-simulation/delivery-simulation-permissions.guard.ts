import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import type { AuthRequest } from "../auth/auth.types.js"

/** Chức vụ được dùng công cụ giả lập giao hàng: quản trị viên và nhân viên vận hành. */
const ALLOWED_ROLES = ["QuanTriVien", "NhanVienVanHanh"]

/**
 * Chỉ nhân viên sàn đang hoạt động có chức vụ vận hành mới dùng công cụ giả lập giao
 * hàng. Kiểm tra lại trạng thái tài khoản trong DB thay vì chỉ tin vai trò trong token.
 */
@Injectable()
export class DeliverySimulationPermissionsGuard implements CanActivate {
  constructor(private readonly db: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const { user } = context.switchToHttp().getRequest<AuthRequest>()
    if (
      !user ||
      user.role !== "NhanVien" ||
      !/^[1-9][0-9]{0,18}$/.test(user.id) ||
      BigInt(user.id) > 9223372036854775807n
    )
      this.deny()
    const staff = await this.db.nhanVienSan.findUnique({
      where: { idNhanVien: BigInt(user.id) },
      select: {
        chucVu: true,
        nguoiDung: { select: { vaiTro: true, trangThai: true } },
      },
    })
    if (
      !staff ||
      staff.nguoiDung.vaiTro !== "NhanVien" ||
      staff.nguoiDung.trangThai !== "HoatDong" ||
      !ALLOWED_ROLES.includes(staff.chucVu)
    )
      this.deny()
    return true
  }

  private deny(): never {
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Không có quyền dùng công cụ giả lập giao hàng",
    })
  }
}
