import type { Prisma } from "../../../generated/prisma/client.js"
import { storeRolesWith } from "../admin-stores/store-permissions.guard.js"
import type { NotificationWriter } from "../shop-notifications/notification-writer.service.js"

// Báo nhân viên có quyền duyệt gian hàng (stores.review: QuanTriVien,
// KiemDuyetVien) khi có hồ sơ cửa hàng mới hoặc gửi lại. Ghi trong giao dịch của
// bên gọi để không báo cho thao tác đã bị hoàn tác. Đích "store" mở trang duyệt.

export async function notifyStoreReviewers(
  tx: Prisma.TransactionClient,
  writer: NotificationWriter,
  store: { id: bigint; name: string },
  resubmitted: boolean,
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
        title: resubmitted
          ? "Hồ sơ cửa hàng gửi lại chờ duyệt"
          : "Hồ sơ cửa hàng mới chờ duyệt",
        content: `Cửa hàng ${store.name} ${resubmitted ? "đã gửi lại" : "vừa gửi"} hồ sơ xét duyệt.`,
        target: { kind: "store", id: store.id.toString() },
        storeId: store.id,
        sentAt,
      },
      tx
    )
  return reviewers.length
}
