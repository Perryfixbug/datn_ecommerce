# S-035 Xem nội dung trò chuyện

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-035](../../specs/functions.md#L296)                                                                                    |
| Tham chiếu nghiệp vụ       | U8; 1.105                                                                                                                 |
| Actor                      | Người bán                                                                                                                 |
| Method/path                | `GET /api/v1/seller/conversations/{conversationId}/messages`<br>`POST /api/v1/seller/conversations/{conversationId}/read` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan.         |

### Request

- conversationId, cursor khi xem và mốc đã đọc khi cập nhật.

### Response thành công

- Lịch sử tin nhắn và kết quả đánh dấu đã đọc.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Hội thoại ngoài phạm vi.

### Quy tắc nghiệp vụ

- Mở lịch sử và đánh dấu tin nhắn đã đọc.
- Đề xuất tách ghi trạng thái đọc khỏi GET, tương ứng Shop C-047.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
