# C-052 Xem chi tiết thông báo

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-notifications.tsp](../../../packages/api-spec/typespec/shop-notifications.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-052](../../specs/functions.md#L201)                                                             |
| Tham chiếu nghiệp vụ       | U10; 1.63; R-06                                                                                    |
| Actor                      | Người mua                                                                                          |
| Method/path                | `GET /api/v1/notifications/{notificationId}`<br>`POST /api/v1/notifications/{notificationId}/read` |
| Operation                  | `ShopNotifications_getNotification`, `ShopNotifications_markNotificationRead`                      |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; thông báo phải thuộc tài khoản trong phiên.                |

### Request

- Path `notificationId`: bigint dương dạng chuỗi. POST không có body.

### Response thành công

- `200 NotificationDetail` cho cả GET và POST: các trường của C-051 cộng `target` (`kind`: `order`, `return`, `review`, `conversation`, `case`, `wallet`, `product`, `store`; `id` theo định dạng của loại) hoặc `null`.
- POST trả bản ghi sau khi đánh dấu `read: true`; gọi lặp trả cùng kết quả.

### Lỗi

- `400`: ID sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: thông báo không tồn tại hoặc thuộc tài khoản khác.

### Quy tắc nghiệp vụ

- GET chỉ đọc, không đổi trạng thái (R-06; khác Admin A-043 đang đánh dấu khi GET).
- `target` chỉ trả khi backend đã xác minh người gọi còn quyền xem đối tượng; mất quyền hoặc đối tượng không còn thì trả `null`, client không tự dựng đích.

### Đối chiếu thiết kế

- Khớp frontend: GET chi tiết rồi POST `/read` riêng. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=114-6384)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `ShopNotifications.getNotification`, `ShopNotifications.markNotificationRead`. Chưa có handler NestJS và kiểm thử HTTP.
