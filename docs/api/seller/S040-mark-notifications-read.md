# S-040 Đánh dấu tất cả đã đọc

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-notifications.tsp](../../../packages/api-spec/typespec/seller-notifications.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                        |
| -------------------------- | --------------------------------------------------------------- |
| Mã chức năng               | [S-040](../../specs/functions.md#L306)                          |
| Tham chiếu nghiệp vụ       | U10; 1.64; R-06                                                 |
| Actor                      | Người bán                                                       |
| Method/path                | `POST /api/v1/seller/notifications/read-all`                    |
| Operation                  | `SellerNotifications_markAllSellerNotificationsRead`            |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; tài khoản lấy từ phiên. |

### Request

- Không có tham số hoặc body.

### Response thành công

- `200 MarkAllResult`: `updatedCount`; gọi lặp khi không còn mục chưa đọc trả 0.

### Lỗi

- `401`/`403`: thiếu phiên hoặc không phải người bán.

### Quy tắc nghiệp vụ

- Cập nhật mọi thông báo chưa đọc của tài khoản (mọi gian hàng) có `sentAt` không muộn hơn thời điểm bắt đầu xử lý; thông báo đến sau giữ chưa đọc.

### Đối chiếu thiết kế

- Cùng dạng Admin A-044. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=336-15347)

### Liên kết triển khai

- TypeSpec: `SellerNotifications.markAllSellerNotificationsRead`. Chưa có handler NestJS và kiểm thử HTTP.
