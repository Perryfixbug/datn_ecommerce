# S-034 Xem danh sách trò chuyện

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-messaging.tsp](../../../packages/api-spec/typespec/seller-messaging.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------- |
| Mã chức năng               | [S-034](../../specs/functions.md#L295)                                              |
| Tham chiếu nghiệp vụ       | U8; 1.105; R-02; R-07                                                               |
| Actor                      | Người bán                                                                           |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/conversations`                                 |
| Operation                  | `SellerConversations_listSellerConversations`                                       |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; `storeId` phải thuộc người bán trong phiên. |

### Request

- Query `cursor` (`ConversationCursor`), `limit` 1–50 (mặc định 20), `unread=true`.

### Response thành công

- `200 SellerConversationPage`: `items` (`conversationId`, `buyer.name`, `lastMessage`, `unreadCount`), `nextCursor`, `unreadConversationCount`, `responseRate`.
- `responseRate` theo R-02: phần trăm nguyên 0–100 = hội thoại có ít nhất một tin thật từ mỗi bên / hội thoại có ít nhất một tin thật từ người mua × 100, bỏ tin tự động; `null` khi mẫu số bằng 0.

### Lỗi

- `400`: tham số sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: gian hàng không thuộc người bán.

### Quy tắc nghiệp vụ

- Tin cuối mới nhất trước, cùng thời điểm theo `conversationId` giảm dần.
- Người bán không chủ động mở hội thoại; hội thoại do người mua mở (C-049/C-050).
- Không trả email/số điện thoại người mua.

### Liên kết triển khai

- TypeSpec: `SellerConversations.listSellerConversations`. Chưa có handler NestJS và kiểm thử HTTP.
