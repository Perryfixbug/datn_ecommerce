# S-040 Đánh dấu tất cả đã đọc

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-040](../../specs/functions.md#L306)                                                                            |
| Tham chiếu nghiệp vụ       | U10; 1.64                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/notifications/read-all`                                                                      |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Tài khoản từ phiên, mốc cập nhật nếu cần.

### Response thành công

- Đề xuất trả `updatedCount`. Gọi lại khi không có mục chưa đọc mới trả 0. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Phiên không hợp lệ.

### Quy tắc nghiệp vụ

- Cập nhật trạng thái toàn bộ thông báo của tài khoản.
- Chốt cách xử lý thông báo đến đồng thời.

### Đối chiếu thiết kế

- Đề xuất `updatedCount` và hỗ trợ gọi lặp theo Admin A-044. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=336-15347)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
