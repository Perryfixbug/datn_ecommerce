# C-054 Trao đổi với chatbot

Trạng thái **HOÃN** — không có operation TypeSpec theo quyết định R-18 (chatbot hoãn). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                   |
| -------------------------- | ---------------------------------------------------------- |
| Mã chức năng               | [C-054](../../specs/functions.md#L203)                     |
| Tham chiếu nghiệp vụ       | YC chatbot; R-18                                           |
| Actor                      | Người mua                                                  |
| Method/path                | Chưa xác định (đề xuất cũ `POST /api/v1/chatbot/messages`) |
| Xác thực và quyền truy cập | Chưa xác định.                                             |

### Lý do hoãn

- R-18 (review ngày 29/11/2026) chốt hoãn chatbot. Chưa chốt nguồn kiến thức, dữ liệu riêng tư được dùng, provider, tiêu chí nghiệm thu và xử lý khi không trả lời được (mục 13 trong [quy ước API](../common-conventions.md)).
- Không thêm operation, schema hay route giữ chỗ cho tới khi có quyết định mới.

### Điều kiện mở lại

- Chốt provider và nguồn kiến thức, phạm vi dữ liệu người mua được dùng, giới hạn tần suất và hành vi khi provider không khả dụng.

### Liên kết triển khai

- Không có TypeSpec, handler hay kiểm thử HTTP.
