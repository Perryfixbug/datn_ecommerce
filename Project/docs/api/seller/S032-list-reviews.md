# S-032 Xem đánh giá

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-032](../../specs/functions.md#L293)                                                                            |
| Tham chiếu nghiệp vụ       | U6; 1.103                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/reviews`                                                                                      |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Bộ lọc loại đánh giá, chưa phản hồi và cursor.

### Response thành công

- Danh sách đánh giá thuộc gian hàng.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Bộ lọc sai hoặc cursor không hợp lệ.

### Quy tắc nghiệp vụ

- Xem đánh giá sản phẩm/cửa hàng, lọc chưa phản hồi.

### Đối chiếu thiết kế

- Thêm lọc theo số sao bên cạnh bộ lọc chưa phản hồi theo đặc tả. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=354-15780)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
