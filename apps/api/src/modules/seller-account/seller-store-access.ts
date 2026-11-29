import { NotFoundException } from "@nestjs/common"
import type { Prisma } from "../../../generated/prisma/client.js"

// Kiểm tra sở hữu gian hàng theo từng request (R-07) cho các module người bán.

type StoreReader = { cuaHang: Prisma.TransactionClient["cuaHang"] }

const ownedStoreSelect = {
  idCuaHang: true,
  tenShop: true,
  trangThai: true,
  trangThaiXacMinh: true,
} satisfies Prisma.CuaHangSelect

export type OwnedStore = Prisma.CuaHangGetPayload<{
  select: typeof ownedStoreSelect
}>

/** Gian hàng của người bán trong phiên; không tồn tại hoặc thuộc người khác trả 404. */
export async function findOwnedStore(
  db: StoreReader,
  store: bigint,
  seller: bigint
): Promise<OwnedStore> {
  const row = await db.cuaHang.findFirst({
    where: { idCuaHang: store, idNguoiBan: seller },
    select: ownedStoreSelect,
  })
  if (!row)
    throw new NotFoundException({
      code: "NOT_FOUND",
      message: "Không tìm thấy gian hàng",
    })
  return row
}

/** Gian hàng được phép bán: đang hoạt động và đã được duyệt (R-07). */
export function canSell(store: OwnedStore) {
  return (
    store.trangThai === "HoatDong" && store.trangThaiXacMinh === "DaXacMinh"
  )
}
