# C-051 Xem danh sách thông báo

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-notifications.tsp](../../../packages/api-spec/typespec/shop-notifications.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                        |
| -------------------------- | --------------------------------------------------------------- |
| Mã chức năng               | [C-051](../../specs/functions.md#L200)                          |
| Tham chiếu nghiệp vụ       | U10; 1.62; R-06                                                 |
| Actor                      | Người mua                                                       |
| Method/path                | `GET /api/v1/notifications`                                     |
| Operation                  | `ShopNotifications_listNotifications`                           |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; tài khoản lấy từ phiên. |

### Request

- Query `cursor` (`<thời điểm gửi UTC>|<id>`, cùng định dạng Admin A-042), `limit` 1–100 (mặc định 20), `read` (`false` chỉ lấy chưa đọc; không truyền lấy tất cả).

### Response thành công

- `200 NotificationPage`: `items`, `nextCursor`, `unreadCount` (tổng chưa đọc của tài khoản, không phụ thuộc bộ lọc).
- Mỗi mục: `id`, `type` (`DonHang`, `ThanhToan`, `HoanTien`, `TranhChap`, `TinNhan`, `HeThong`), `title`, `content`, `read`, `sentAt`. Danh sách không trả đích điều hướng.

### Lỗi

- `400`: cursor, limit hoặc `read` sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người mua.

### Quy tắc nghiệp vụ

- Mới nhất trước, cùng thời điểm theo ID giảm dần; chỉ thông báo của tài khoản trong phiên.

### Đối chiếu thiết kế

- Khớp frontend `components/anha-buyer-notifications.tsx` (`limit`, `read=false`, `cursor`; `items/nextCursor/unreadCount`). Trường `type` là bổ sung, schema Zod frontend bỏ qua được. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=114-6384)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `ShopNotifications.listNotifications`. Chưa có handler NestJS và kiểm thử HTTP.
