# S-039 Xem chi tiết thông báo

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-039](../../specs/functions.md#L305)                                                                            |
| Tham chiếu nghiệp vụ       | U10; 1.63                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/notifications/{notificationId}`<br>`POST /api/v1/seller/notifications/{notificationId}/read`  |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- notificationId.

### Response thành công

- Nội dung và kết quả đánh dấu đã đọc.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Thông báo ngoài phạm vi.

### Quy tắc nghiệp vụ

- GET đọc chi tiết. POST riêng đánh dấu đã đọc. Kiểm tra quyền độc lập trước khi trả đích điều hướng.

### Đối chiếu thiết kế

- Chỉ cung cấp đích điều hướng khi xác minh quyền. Phương thức đánh dấu đọc xem R-06. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=336-15347)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
