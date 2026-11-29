# C-027 Đổi biến thể trong giỏ

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-027](../../specs/functions.md#L156)                                                                                     |
| Tham chiếu nghiệp vụ       | U3; 1.33                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `PATCH /api/v1/cart/items/{itemId}`                                                                                        |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Biến thể mới và số lượng nếu cần.

### Response thành công

- Dòng giỏ sau đổi, giá và tổng tiền cập nhật.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Biến thể không cùng sản phẩm hoặc thiếu tồn kho.

### Quy tắc nghiệp vụ

- Đổi phân loại, cập nhật giá và kiểm tra số lượng khả dụng.
- Cách xử lý nếu giỏ đã có biến thể đích TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
