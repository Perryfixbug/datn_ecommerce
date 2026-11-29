# S-039 Xem chi tiết thông báo

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-notifications.tsp](../../../packages/api-spec/typespec/seller-notifications.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-039](../../specs/functions.md#L305)                                                                           |
| Tham chiếu nghiệp vụ       | U10; 1.63; R-06                                                                                                  |
| Actor                      | Người bán                                                                                                        |
| Method/path                | `GET /api/v1/seller/notifications/{notificationId}`<br>`POST /api/v1/seller/notifications/{notificationId}/read` |
| Operation                  | `SellerNotifications_getSellerNotification`, `SellerNotifications_markSellerNotificationRead`                    |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; thông báo thuộc tài khoản trong phiên.                                   |

### Request

- Path `notificationId`: bigint dương dạng chuỗi. POST không có body.

### Response thành công

- `200 SellerNotificationDetail` cho GET và POST: trường của S-038 cộng `target` (cùng model C-052) hoặc `null`. POST trả `read: true`; gọi lặp trả cùng kết quả.

### Lỗi

- `400`: ID sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: thông báo không tồn tại hoặc thuộc tài khoản khác.

### Quy tắc nghiệp vụ

- GET chỉ đọc (R-06). `target` chỉ trả khi backend xác minh người bán còn sở hữu gian hàng/đối tượng liên quan.

### Đối chiếu thiết kế

- [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=336-15347) · [Ma trận tương thích](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `SellerNotifications.getSellerNotification`, `SellerNotifications.markSellerNotificationRead`. Chưa có handler NestJS và kiểm thử HTTP.
