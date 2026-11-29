# C-026 Cập nhật số lượng trong giỏ

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-026](../../specs/functions.md#L155)                                                                                     |
| Tham chiếu nghiệp vụ       | U3; 1.32                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `PATCH /api/v1/cart/items/{itemId}`                                                                                        |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Số lượng mới.

### Response thành công

- Dòng giỏ và tổng tiền sau tính lại.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Số lượng không hợp lệ hoặc vượt tồn kho.

### Quy tắc nghiệp vụ

- Tính lại thành tiền; chặn số lượng vượt tồn kho.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
