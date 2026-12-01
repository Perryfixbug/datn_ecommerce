# C-047 Xem nội dung trò chuyện

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-messaging.tsp](../../../packages/api-spec/typespec/shop-messaging.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-047](../../specs/functions.md#L196)                                                                      |
| Tham chiếu nghiệp vụ       | U8; 1.105                                                                                                   |
| Actor                      | Người mua                                                                                                   |
| Method/path                | `GET /api/v1/conversations/{conversationId}/messages`<br>`POST /api/v1/conversations/{conversationId}/read` |
| Operation                  | `ShopConversations_listMessages`, `ShopConversations_markConversationRead`                                  |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; thành phần `buyerId` của hội thoại phải là người mua của phiên.     |

### Request

- Path `conversationId`: `buyerId:storeId`, mỗi thành phần bigint dương.
- GET query `cursor` = `messageId` của tin cũ nhất trang trước, `limit` 1–100 (mặc định 30).
- POST `/read` không có body.

### Response thành công

- `GET 200 MessagePage`: `items` mới nhất trước theo `messageId` giảm dần, `nextCursor`. Mỗi `Message`: `messageId`, `sender` (`NguoiMua`/`CuaHang`), `content`, `automatic`, `read` (bên nhận đã đọc), `sentAt`.
- `POST 200 ReadResult`: `updatedCount` là số tin của gian hàng vừa chuyển sang đã đọc; gọi lặp trả 0.

### Lỗi

- `400`: ID hoặc cursor sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: hội thoại không tồn tại hoặc thuộc người mua khác.

### Quy tắc nghiệp vụ

- GET chỉ đọc, không đổi trạng thái; đánh dấu đọc tách sang POST giống R-06.
- POST chỉ cập nhật tin do gian hàng gửi, không chạm tin của người mua.

### Liên kết triển khai

- TypeSpec: `ShopConversations.listMessages`, `ShopConversations.markConversationRead`. Chưa có handler NestJS và kiểm thử HTTP.
