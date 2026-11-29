# C-052 Xem chi tiết thông báo

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-052](../../specs/functions.md#L201)                                                                                     |
| Tham chiếu nghiệp vụ       | U10; 1.63                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/notifications/{notificationId}`<br>`POST /api/v1/notifications/{notificationId}/read`                         |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- notificationId.

### Response thành công

- Nội dung và kết quả đánh dấu đã đọc.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Thông báo ngoài phạm vi.

### Quy tắc nghiệp vụ

- GET đọc chi tiết. POST `/read` đánh dấu thông báo của chính người gọi và hỗ trợ gọi lặp. Chỉ trả đích điều hướng khi đối tượng liên quan đã qua kiểm tra quyền.

### Đối chiếu thiết kế

- Xác minh quyền với đối tượng trước khi cung cấp đích điều hướng. Admin A-043 hiện đánh dấu đọc khi GET; lựa chọn thao tác Shop xem R-06. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=114-6384)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
