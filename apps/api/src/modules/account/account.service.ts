import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import type {
  BuyerAccountRegisterBuyerBody,
  SellerProfileGetProfileResponse,
  SellerProfileUpdateProfileBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import type { AuthUser } from "../auth/auth.types.js"
import { PasswordService } from "../auth/password.service.js"

import { profileFieldsData, profileFieldsView } from "./profile-fields.js"

export type AccountRole = "NguoiMua" | "NguoiBan"
/** Hồ sơ cơ bản chung (người bán); hồ sơ người mua thêm ảnh đại diện ở BuyerAccountService. */
export type AccountProfile = z.infer<typeof SellerProfileGetProfileResponse>

const profileSelect = {
  idNguoiDung: true,
  hoTen: true,
  email: true,
  soDienThoai: true,
  ngaySinh: true,
  gioiTinh: true,
} satisfies Prisma.NguoiDungSelect

function profileView(
  row: Prisma.NguoiDungGetPayload<{ select: typeof profileSelect }>
): AccountProfile {
  return {
    id: row.idNguoiDung.toString(),
    name: row.hoTen,
    email: row.email,
    phone: row.soDienThoai,
    ...profileFieldsView(row),
  }
}

function duplicate(): never {
  throw new ConflictException({
    code: "ACCOUNT_CONFLICT",
    message: "Không thể đăng ký với thông tin đã cung cấp",
  })
}

@Injectable()
export class AccountService {
  constructor(
    private readonly db: PrismaService,
    private readonly passwords: PasswordService
  ) {}

  async register(
    input: z.infer<typeof BuyerAccountRegisterBuyerBody>,
    role: AccountRole = "NguoiMua"
  ): Promise<AuthUser> {
    // Giữ email đúng dạng nhập để tương thích với đăng nhập hiện tại.
    const id = (randomBytes(8).readBigUInt64BE() & 0x3fffffffffffffffn) + 1n
    const hash = await this.passwords.hash(input.password)
    try {
      return await this.db.$transaction(
        async (tx) => {
          const existing = await tx.nguoiDung.findFirst({
            where: {
              OR: [
                { email: { equals: input.email, mode: "insensitive" } },
                { soDienThoai: input.phone, vaiTro: role },
              ],
            },
            select: { idNguoiDung: true },
          })
          if (existing) duplicate()
          const row = await tx.nguoiDung.create({
            data: {
              idNguoiDung: id,
              email: input.email,
              soDienThoai: input.phone,
              matKhauHash: hash,
              hoTen: role === "NguoiBan" ? "Người bán" : "Người mua",
              vaiTro: role,
              trangThai: "HoatDong",
              ...(role === "NguoiBan"
                ? { nguoiBan: { create: {} } }
                : { nguoiMua: { create: {} } }),
            },
            select: {
              idNguoiDung: true,
              email: true,
              hoTen: true,
              vaiTro: true,
            },
          })
          return {
            id: row.idNguoiDung.toString(),
            email: row.email,
            name: row.hoTen,
            role: row.vaiTro,
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        duplicate()
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
      )
        throw new ConflictException({
          code: "REGISTRATION_RETRY",
          message: "Đăng ký bị xung đột. Vui lòng thử lại.",
        })
      throw error
    }
  }

  async profile(
    id: bigint,
    role: AccountRole = "NguoiMua"
  ): Promise<AccountProfile> {
    const row = await this.db.nguoiDung.findFirst({
      where: { idNguoiDung: id, vaiTro: role, trangThai: "HoatDong" },
      select: profileSelect,
    })
    if (!row)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy hồ sơ",
      })
    return profileView(row)
  }

  async updateProfile(
    id: bigint,
    input: z.infer<typeof SellerProfileUpdateProfileBody>,
    role: AccountRole = "NguoiMua"
  ): Promise<AccountProfile> {
    try {
      return profileView(
        await this.db.nguoiDung.update({
          where: { idNguoiDung: id, vaiTro: role, trangThai: "HoatDong" },
          data: {
            hoTen: input.name.trim(),
            ...profileFieldsData(input),
            updatedAt: new Date(),
          },
          select: profileSelect,
        })
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      )
        throw new NotFoundException({
          code: "NOT_FOUND",
          message: "Không tìm thấy hồ sơ",
        })
      throw error
    }
  }

  async changePassword(
    id: bigint,
    input: {
      currentPassword: string
      newPassword: string
      confirmPassword: string
    },
    role: AccountRole = "NguoiMua"
  ) {
    if (input.newPassword !== input.confirmPassword)
      throw new BadRequestException({
        code: "PASSWORD_CONFIRMATION_MISMATCH",
        message: "Mật khẩu xác nhận không khớp",
      })
    const where = { idNguoiDung: id, vaiTro: role, trangThai: "HoatDong" }
    const row = await this.db.nguoiDung.findFirst({
      where,
      select: { matKhauHash: true, authVersion: true },
    })
    if (
      !row ||
      !(await this.passwords.verify(input.currentPassword, row.matKhauHash))
    )
      throw new BadRequestException({
        code: "INVALID_CURRENT_PASSWORD",
        message: "Mật khẩu hiện tại không đúng",
      })

    await this.replacePassword(id, row.authVersion, input.newPassword, role)
  }

  async replacePassword(
    id: bigint,
    authVersion: number,
    password: string,
    role: AccountRole = "NguoiMua"
  ) {
    const hash = await this.passwords.hash(password)
    await this.db.$transaction(async (tx) => {
      const changed = await tx.nguoiDung.updateMany({
        where: {
          idNguoiDung: id,
          vaiTro: role,
          trangThai: "HoatDong",
          authVersion,
        },
        data: {
          matKhauHash: hash,
          authVersion: { increment: 1 },
          updatedAt: new Date(),
        },
      })
      if (!changed.count)
        throw new ConflictException({
          code: "PASSWORD_CHANGE_CONFLICT",
          message: "Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.",
        })
      await tx.refreshToken.updateMany({
        where: { idNguoiDung: id, revokedAt: null },
        data: { revokedAt: new Date() },
      })
    })
  }
}
