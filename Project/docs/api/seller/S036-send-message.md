# S-036 Gửi tin nhắn

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-036](../../specs/functions.md#L297)                                                                            |
| Tham chiếu nghiệp vụ       | U8; 1.106                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/conversations/{conversationId}/messages`                                                     |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Nội dung và tham chiếu tệp nếu được hỗ trợ.

### Response thành công

- Tin nhắn được tiếp nhận.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Tin nhắn trống, tệp sai hoặc hội thoại ngoài phạm vi.

### Quy tắc nghiệp vụ

- Gửi nội dung cho người mua trong cuộc trò chuyện có quyền truy cập.
- Chốt giới hạn nội dung/tệp và xử lý gửi lặp.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
