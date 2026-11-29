# C-022 Chọn biến thể, số lượng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-022](../../specs/functions.md#L151)                           |
| Tham chiếu nghiệp vụ       | U2; 1.29                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/products/{productId}/variants/{variantId}`          |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- productId, variantId; cách gửi số lượng để kiểm tra TBD.

### Response thành công

- Giá và thông tin khả dụng của biến thể.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Biến thể không thuộc sản phẩm hoặc số lượng không khả dụng.

### Quy tắc nghiệp vụ

- Chọn màu sắc/kích thước/phân loại, cập nhật giá và kiểm tra tồn kho biến thể.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
