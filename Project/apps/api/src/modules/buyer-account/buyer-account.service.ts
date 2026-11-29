import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import { randomBytes } from "node:crypto"
import type { z } from "zod"
import type {
  BuyerProfileCreateAddressBody,
  BuyerProfileListAddressesResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

import { addressCodes, resolveLocation } from "./buyer-locations.js"

type AddressInput = z.infer<typeof BuyerProfileCreateAddressBody>

const addressSelect = {
  idDiaChi: true,
  nguoiNhan: true,
  soDienThoai: true,
  diaChiChiTiet: true,
  xa: true,
  tinh: true,
  loaiDiaChi: true,
  macDinh: true,
} satisfies Prisma.DiaChiSelect

function addressView(
  row: Prisma.DiaChiGetPayload<{ select: typeof addressSelect }>
) {
  return {
    addressId: row.idDiaChi.toString(),
    recipientName: row.nguoiNhan,
    phone: row.soDienThoai,
    address: [row.diaChiChiTiet, row.xa, row.tinh].filter(Boolean).join(", "),
    detail: row.diaChiChiTiet,
    type: row.loaiDiaChi,
    isDefault: row.macDinh,
    ...addressCodes(row.tinh, row.xa),
  }
}

function addressData(input: AddressInput) {
  return {
    ...resolveLocation(input.provinceCode, input.wardCode),
    nguoiNhan: input.recipientName.trim(),
    soDienThoai: input.phone,
    diaChiChiTiet: input.detail.trim(),
    loaiDiaChi: input.type,
  }
}

@Injectable()
export class BuyerAccountService {
  constructor(private readonly db: PrismaService) {}

  async createAddress(id: bigint, input: AddressInput) {
    const data = addressData(input)
    try {
      return await this.db.$transaction(
        async (tx) => {
          const previousDefault = await tx.diaChi.findFirst({
            where: { idNguoiMua: id, macDinh: true },
            select: { idDiaChi: true },
          })
          const row = await tx.diaChi.create({
            data: {
              ...data,
              idDiaChi:
                (randomBytes(8).readBigUInt64BE() & 0x3fffffffffffffffn) + 1n,
              idNguoiMua: id,
              macDinh: !previousDefault,
            },
            select: addressSelect,
          })
          return addressView(row)
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code)
      )
        throw new ConflictException({
          code: "ADDRESS_DEFAULT_CONFLICT",
          message: "Địa chỉ vừa thay đổi. Vui lòng thử lại.",
        })
      throw error
    }
  }

  async updateAddress(id: bigint, addressId: string, input: AddressInput) {
    const key = BigInt(addressId)
    if (key > 9223372036854775807n)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "ID địa chỉ không hợp lệ",
      })
    try {
      const row = await this.db.diaChi.update({
        where: { idDiaChi: key, idNguoiMua: id },
        data: { ...addressData(input), updatedAt: new Date() },
        select: addressSelect,
      })
      return addressView(row)
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      )
        throw new NotFoundException({
          code: "NOT_FOUND",
          message: "Không tìm thấy địa chỉ",
        })
      throw error
    }
  }

  async setDefault(id: bigint, addressId: string) {
    const key = BigInt(addressId)
    if (key > 9223372036854775807n)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "ID địa chỉ không hợp lệ",
      })
    try {
      return await this.db.$transaction(
        async (tx) => {
          const where = { idDiaChi: key, idNguoiMua: id }
          const select = addressSelect
          const row = await tx.diaChi.findFirst({ where, select })
          if (!row)
            throw new NotFoundException({
              code: "NOT_FOUND",
              message: "Không tìm thấy địa chỉ",
            })
          await tx.diaChi.updateMany({
            where: { idNguoiMua: id, idDiaChi: { not: key }, macDinh: true },
            data: { macDinh: false, updatedAt: new Date() },
          })
          if (!row.macDinh)
            await tx.diaChi.update({
              where,
              data: { macDinh: true, updatedAt: new Date() },
              select,
            })
          return addressView({ ...row, macDinh: true })
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
      )
        throw new ConflictException({
          code: "ADDRESS_DEFAULT_CONFLICT",
          message: "Địa chỉ vừa thay đổi. Vui lòng thử lại.",
        })
      throw error
    }
  }

  async deleteAddress(id: bigint, addressId: string) {
    const key = BigInt(addressId)
    if (key > 9223372036854775807n)
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "ID địa chỉ không hợp lệ",
      })
    const where = { idDiaChi: key, idNguoiMua: id }
    const deleted = await this.db.diaChi.deleteMany({
      where: { ...where, macDinh: false },
    })
    if (deleted.count) return
    const row = await this.db.diaChi.findFirst({
      where,
      select: { idDiaChi: true },
    })
    if (!row)
      throw new NotFoundException({
        code: "NOT_FOUND",
        message: "Không tìm thấy địa chỉ",
      })
    throw new ConflictException({
      code: "ADDRESS_DEFAULT_CONFLICT",
      message: "Hãy chọn địa chỉ mặc định khác trước khi xóa",
    })
  }

  async addresses(
    id: bigint
  ): Promise<z.infer<typeof BuyerProfileListAddressesResponse>> {
    const rows = await this.db.diaChi.findMany({
      where: { idNguoiMua: id },
      orderBy: [{ macDinh: "desc" }, { idDiaChi: "desc" }],
      select: addressSelect,
    })
    return { items: rows.map(addressView) }
  }
}
