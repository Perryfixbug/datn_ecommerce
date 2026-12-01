# C-053 Đánh dấu tất cả đã đọc

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-notifications.tsp](../../../packages/api-spec/typespec/shop-notifications.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                        |
| -------------------------- | --------------------------------------------------------------- |
| Mã chức năng               | [C-053](../../specs/functions.md#L202)                          |
| Tham chiếu nghiệp vụ       | U10; 1.64; R-06                                                 |
| Actor                      | Người mua                                                       |
| Method/path                | `POST /api/v1/notifications/read-all`                           |
| Operation                  | `ShopNotifications_markAllNotificationsRead`                    |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; tài khoản lấy từ phiên. |

### Request

- Không có tham số hoặc body.

### Response thành công

- `200 MarkAllResult`: `updatedCount` là số thông báo của người gọi vừa chuyển sang đã đọc; gọi lặp khi không còn mục chưa đọc trả 0.

### Lỗi

- `401`/`403`: thiếu phiên hoặc không phải người mua.

### Quy tắc nghiệp vụ

- Chỉ cập nhật thông báo của tài khoản trong phiên có `sentAt` không muộn hơn thời điểm bắt đầu xử lý; thông báo đến đồng thời sau mốc này giữ chưa đọc.

### Đối chiếu thiết kế

- Cùng dạng `updatedCount` với Admin A-044. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=114-6384)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `ShopNotifications.markAllNotificationsRead`. Chưa có handler NestJS và kiểm thử HTTP.
