# C-048 Gửi tin nhắn

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-messaging.tsp](../../../packages/api-spec/typespec/shop-messaging.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                 |
| -------------------------- | ------------------------------------------------------------------------ |
| Mã chức năng               | [C-048](../../specs/functions.md#L197)                                   |
| Tham chiếu nghiệp vụ       | U8; 1.106                                                                |
| Actor                      | Người mua                                                                |
| Method/path                | `POST /api/v1/conversations/{conversationId}/messages`                   |
| Operation                  | `ShopConversations_sendMessage`                                          |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; hội thoại thuộc người mua phiên. |

### Request

- Path `conversationId`: `buyerId:storeId`.
- Body `SendMessageInput`: `content` 1–2000 ký tự, có ký tự khác khoảng trắng. Chỉ hỗ trợ văn bản; chưa có tệp đính kèm vì chưa có API upload.

### Response thành công

- `201 Message` với `sender: "NguoiMua"`, `automatic: false`, `read: false`.

### Lỗi

- `400`: nội dung rỗng/quá dài hoặc ID sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: hội thoại không thuộc người mua.
- `409`: gian hàng bị khóa hoặc không còn hoạt động.

### Quy tắc nghiệp vụ

- Cập nhật thời điểm tin cuối của hội thoại cùng giao dịch ghi tin.
- Có thể kích hoạt trả lời tự động của gian hàng (S-037); tin tự động có `automatic: true` và không tính vào tỷ lệ phản hồi R-02.
- Hợp đồng chưa có khóa chống gửi trùng; gửi lặp tạo tin mới. Xem câu hỏi mở về idempotency.

### Liên kết triển khai

- TypeSpec: `ShopConversations.sendMessage`. Chưa có handler NestJS và kiểm thử HTTP.
