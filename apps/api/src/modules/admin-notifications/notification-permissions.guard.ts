import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import type { AuthRequest } from "../auth/auth.types.js"

@Injectable()
export class NotificationPermissionsGuard implements CanActivate {
  constructor(private readonly db: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const { user } = context.switchToHttp().getRequest<AuthRequest>()
    if (user.role !== "NhanVien") this.deny()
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
      !["QuanTriVien", "NhanVienVanHanh", "KiemDuyetVien"].includes(
        staff.chucVu
      )
    )
      this.deny()
    return true
  }

  private deny(): never {
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Không có quyền xem thông báo nhân viên",
    })
  }
}
