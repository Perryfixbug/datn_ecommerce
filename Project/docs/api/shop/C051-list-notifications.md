# C-051 Xem danh sách thông báo

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-051](../../specs/functions.md#L200)                                                                                     |
| Tham chiếu nghiệp vụ       | U10; 1.62                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/notifications`                                                                                                |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Cursor và bộ lọc đọc/chưa đọc đề xuất.

### Response thành công

- Trang `items`, `nextCursor` và `unreadCount`. Mỗi mục gồm ID, tiêu đề, nội dung, cờ đã đọc và thời điểm gửi. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Cursor hoặc bộ lọc không hợp lệ.

### Quy tắc nghiệp vụ

- Xem thông báo của tài khoản và trạng thái đọc.

### Đối chiếu thiết kế

- Đề xuất `items`, `nextCursor`, `unreadCount` và bộ lọc `read` theo Admin A-042; giới hạn vào tài khoản từ phiên. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=114-6384)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
