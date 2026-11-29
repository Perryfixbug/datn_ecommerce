# C-054 Trao đổi với chatbot

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-054](../../specs/functions.md#L203)                                                                                     |
| Tham chiếu nghiệp vụ       | YC chatbot                                                                                                                 |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/chatbot/messages`                                                                                            |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Câu hỏi và ngữ cảnh được phép dùng.

### Response thành công

- Câu trả lời hoặc hướng xử lý khi thiếu thông tin.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Câu hỏi không hợp lệ hoặc nguồn tư vấn không khả dụng.

### Quy tắc nghiệp vụ

- **Cần làm rõ:** gửi câu hỏi, nhận tư vấn sản phẩm/thông tin cơ bản; chưa chốt kiến thức, dữ liệu riêng tư và xử lý khi không trả lời được.
- Chốt nguồn kiến thức, dữ liệu riêng tư, provider và fallback.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
