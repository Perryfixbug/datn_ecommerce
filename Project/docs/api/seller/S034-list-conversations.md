# S-034 Xem danh sách trò chuyện

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-034](../../specs/functions.md#L295)                                                                            |
| Tham chiếu nghiệp vụ       | U8; 1.105                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/conversations`                                                                                |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Cursor đề xuất.

### Response thành công

- Danh sách hội thoại và trạng thái chưa đọc.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Cursor không hợp lệ.

### Quy tắc nghiệp vụ

- Xem cuộc trò chuyện và trạng thái chưa đọc.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
