# C-028 Xóa sản phẩm khỏi giỏ

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-028](../../specs/functions.md#L157)                                                                                     |
| Tham chiếu nghiệp vụ       | U3; 1.34                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `DELETE /api/v1/cart/items/{itemId}`                                                                                       |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- itemId.

### Response thành công

- Kết quả xóa và tổng tiền cập nhật.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Dòng hàng không tồn tại hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Loại dòng hàng và tính lại tổng tiền.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
