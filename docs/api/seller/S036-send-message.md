# S-036 Gửi tin nhắn

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-messaging.tsp](../../../packages/api-spec/typespec/seller-messaging.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                        |
| -------------------------- | ------------------------------------------------------------------------------- |
| Mã chức năng               | [S-036](../../specs/functions.md#L297)                                          |
| Tham chiếu nghiệp vụ       | U8; 1.106; R-02                                                                 |
| Actor                      | Người bán                                                                       |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/conversations/{conversationId}/messages`  |
| Operation                  | `SellerConversations_sendSellerMessage`                                         |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; gian hàng và hội thoại thuộc người bán. |

### Request

- Body `SendMessageInput`: `content` 1–2000 ký tự, chỉ văn bản.

### Response thành công

- `201 Message` với `sender: "CuaHang"`, `automatic: false`.

### Lỗi

- `400`: nội dung hoặc ID sai ràng buộc.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: gian hàng hoặc hội thoại không thuộc người bán.
- `409`: gian hàng bị Admin khóa.

### Quy tắc nghiệp vụ

- Tin do người bán gửi là tin thật, được tính vào tỷ lệ phản hồi R-02.
- Chưa có khóa chống gửi trùng; xem câu hỏi mở.

### Liên kết triển khai

- TypeSpec: `SellerConversations.sendSellerMessage`. Chưa có handler NestJS và kiểm thử HTTP.
