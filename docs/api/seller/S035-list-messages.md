# S-035 Xem nội dung trò chuyện

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-messaging.tsp](../../../packages/api-spec/typespec/seller-messaging.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-035](../../specs/functions.md#L296)                                                                                                                      |
| Tham chiếu nghiệp vụ       | U8; 1.105                                                                                                                                                   |
| Actor                      | Người bán                                                                                                                                                   |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/conversations/{conversationId}/messages`<br>`POST /api/v1/seller/stores/{storeId}/conversations/{conversationId}/read` |
| Operation                  | `SellerConversations_listSellerMessages`, `SellerConversations_markSellerConversationRead`                                                                  |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; gian hàng thuộc người bán và thành phần `storeId` của `conversationId` trùng path.                                  |

### Request

- Path `storeId`, `conversationId` (`buyerId:storeId`).
- GET query `cursor` (`messageId` tin cũ nhất trang trước), `limit` 1–100 (mặc định 30). POST không có body.

### Response thành công

- `GET 200 MessagePage` (cùng model C-047).
- `POST 200 ReadResult`: `updatedCount` số tin của người mua vừa chuyển sang đã đọc; gọi lặp trả 0.

### Lỗi

- `400`: ID hoặc cursor sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: gian hàng hoặc hội thoại không thuộc người bán.

### Quy tắc nghiệp vụ

- GET chỉ đọc; đánh dấu đọc tách sang POST, tương ứng C-047.

### Liên kết triển khai

- TypeSpec: `SellerConversations.listSellerMessages`, `SellerConversations.markSellerConversationRead`. Chưa có handler NestJS và kiểm thử HTTP.
