# S-038 Xem danh sách thông báo

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-notifications.tsp](../../../packages/api-spec/typespec/seller-notifications.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                        |
| -------------------------- | --------------------------------------------------------------- |
| Mã chức năng               | [S-038](../../specs/functions.md#L304)                          |
| Tham chiếu nghiệp vụ       | U10; 1.62; R-06                                                 |
| Actor                      | Người bán                                                       |
| Method/path                | `GET /api/v1/seller/notifications`                              |
| Operation                  | `SellerNotifications_listSellerNotifications`                   |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; tài khoản lấy từ phiên. |

### Request

- Query `cursor` (`<thời điểm gửi UTC>|<id>`), `limit` 1–100 (mặc định 20), `read`, `storeId` (chỉ thông báo của gian hàng đó; gian hàng phải thuộc người bán).

### Response thành công

- `200 SellerNotificationPage`: `items`, `nextCursor`, `unreadCount` (cả tài khoản, không phụ thuộc bộ lọc).
- Mỗi mục như C-051 cộng `storeId` (null với thông báo cấp tài khoản).

### Lỗi

- `400`: tham số sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: `storeId` không thuộc người bán.

### Quy tắc nghiệp vụ

- Thông báo thuộc tài khoản người bán (không theo gian hàng); mới nhất trước, cùng thời điểm theo ID giảm dần.

### Đối chiếu thiết kế

- Cùng mẫu `items/nextCursor/unreadCount` và lọc `read` của Admin A-042. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=336-15347)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `SellerNotifications.listSellerNotifications`. Chưa có handler NestJS và kiểm thử HTTP.
