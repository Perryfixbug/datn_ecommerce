# C-046 Xem danh sách trò chuyện

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-messaging.tsp](../../../packages/api-spec/typespec/shop-messaging.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                |
| -------------------------- | ----------------------------------------------------------------------- |
| Mã chức năng               | [C-046](../../specs/functions.md#L195)                                  |
| Tham chiếu nghiệp vụ       | U8; 1.105                                                               |
| Actor                      | Người mua                                                               |
| Method/path                | `GET /api/v1/conversations`                                             |
| Operation                  | `ShopConversations_listConversations`                                   |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; chỉ hội thoại của người mua đó. |

### Request

- Query `cursor` (`ConversationCursor`, `<thời điểm tin cuối UTC>|<conversationId>`), `limit` 1–50 (mặc định 20), `unread=true` chỉ lấy hội thoại còn tin chưa đọc.

### Response thành công

- `200 BuyerConversationPage`: `items`, `nextCursor`, `unreadConversationCount` (không phụ thuộc bộ lọc).
- Mỗi mục: `conversationId` (`buyerId:storeId`), `store` (`storeId`, `name`, `imageUrl`), `lastMessage` (`content`, `sender`, `sentAt`) hoặc `null`, `unreadCount`.
- Danh sách rỗng trả `items: []`, `nextCursor: null`.

### Lỗi

- `400`: cursor, limit hoặc bộ lọc sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người mua.

### Quy tắc nghiệp vụ

- Tin cuối mới nhất trước, cùng thời điểm theo `conversationId` giảm dần. Hội thoại vừa mở chưa có tin xếp theo thời điểm tạo.
- Chưa có realtime; client làm mới bằng polling hoặc khi điều hướng.

### Liên kết triển khai

- TypeSpec: `ShopConversations.listConversations`. Chưa có handler NestJS và kiểm thử HTTP.
