# C-048 Gửi tin nhắn

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-048](../../specs/functions.md#L197)                                                                                     |
| Tham chiếu nghiệp vụ       | U8; 1.106                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/conversations/{conversationId}/messages`                                                                     |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Nội dung và tham chiếu tệp nếu có.

### Response thành công

- Tin nhắn đã tiếp nhận.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Nội dung rỗng, tệp không hợp lệ hoặc cuộc trò chuyện ngoài phạm vi.

### Quy tắc nghiệp vụ

- Gửi nội dung trong cuộc trò chuyện với người bán, kiểm tra nội dung/tệp theo luồng.
- Giới hạn tệp, kênh nhận và chống gửi trùng TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
