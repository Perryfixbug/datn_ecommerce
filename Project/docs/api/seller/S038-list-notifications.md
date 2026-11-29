# S-038 Xem danh sách thông báo

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-038](../../specs/functions.md#L304)                                                                            |
| Tham chiếu nghiệp vụ       | U10; 1.62                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/notifications`                                                                                |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Cursor và bộ lọc đã đọc đề xuất.

### Response thành công

- Trang `items`, `nextCursor` và `unreadCount`. Mỗi mục có ID, tiêu đề, nội dung, cờ đã đọc và thời điểm gửi. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Cursor hoặc bộ lọc không hợp lệ.

### Quy tắc nghiệp vụ

- Xem thông báo của tài khoản người bán.

### Đối chiếu thiết kế

- Đề xuất `items`, `nextCursor`, `unreadCount` và lọc `read` theo Admin A-042. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=336-15347)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
