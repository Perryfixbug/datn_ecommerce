# C-047 Xem nội dung trò chuyện

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-047](../../specs/functions.md#L196)                                                                                     |
| Tham chiếu nghiệp vụ       | U8; 1.105                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/conversations/{conversationId}/messages`<br>`POST /api/v1/conversations/{conversationId}/read`                |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- conversationId, cursor và mốc đọc đề xuất.

### Response thành công

- Lịch sử và kết quả cập nhật trạng thái đọc.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Cuộc trò chuyện ngoài phạm vi.

### Quy tắc nghiệp vụ

- Mở lịch sử với người bán và đánh dấu tin nhắn đã đọc.
- Đề xuất tách thao tác ghi trạng thái đọc khỏi GET; chốt polling/realtime.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
