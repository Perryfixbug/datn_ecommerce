import type { Prisma } from "../../../generated/prisma/client.js"
import { storeRolesWith } from "../admin-stores/store-permissions.guard.js"
import type { NotificationWriter } from "../shop-notifications/notification-writer.service.js"

// Báo nhân viên có quyền duyệt gian hàng (stores.review: QuanTriVien,
// KiemDuyetVien) khi có hồ sơ cửa hàng mới, gửi lại hoặc yêu cầu đổi tên/SĐT/
// địa chỉ. Ghi trong giao dịch của bên gọi để không báo cho thao tác đã bị hoàn
// tác. Đích "store" mở trang duyệt.

export type StoreReviewKind = "new" | "resubmitted" | "infoChange"

const MESSAGES: Record<
  StoreReviewKind,
  { title: string; content: (name: string) => string }
> = {
  new: {
    title: "Hồ sơ cửa hàng mới chờ duyệt",
    content: (name) => `Cửa hàng ${name} vừa gửi hồ sơ xét duyệt.`,
  },
  resubmitted: {
    title: "Hồ sơ cửa hàng gửi lại chờ duyệt",
    content: (name) => `Cửa hàng ${name} đã gửi lại hồ sơ xét duyệt.`,
  },
  infoChange: {
    title: "Yêu cầu đổi thông tin gian hàng",
    content: (name) =>
      `Cửa hàng ${name} yêu cầu đổi tên, số điện thoại hoặc địa chỉ.`,
  },
}

export async function notifyStoreReviewers(
  tx: Prisma.TransactionClient,
  writer: NotificationWriter,
  store: { id: bigint; name: string },
  kind: StoreReviewKind,
  sentAt: Date
) {
  const reviewers = await tx.nhanVienSan.findMany({
    where: {
      chucVu: { in: storeRolesWith("stores.review") },
      nguoiDung: { trangThai: "HoatDong", vaiTro: "NhanVien" },
    },
    select: { idNhanVien: true },
  })
  for (const { idNhanVien } of reviewers)
    await writer.notify(
      {
        userId: idNhanVien,
        type: "HeThong",
        title: MESSAGES[kind].title,
        content: MESSAGES[kind].content(store.name),
        target: { kind: "store", id: store.id.toString() },
        storeId: store.id,
        sentAt,
      },
      tx
    )
  return reviewers.length
}
