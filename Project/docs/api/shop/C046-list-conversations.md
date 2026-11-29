# C-046 Xem danh sách trò chuyện

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-046](../../specs/functions.md#L195)                                                                                     |
| Tham chiếu nghiệp vụ       | U8; 1.105                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/conversations`                                                                                                |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Cursor đề xuất.

### Response thành công

- Danh sách cuộc trò chuyện và trạng thái chưa đọc.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Cursor không hợp lệ.

### Quy tắc nghiệp vụ

- Hiển thị cuộc trò chuyện, phân biệt cuộc có tin chưa đọc.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
