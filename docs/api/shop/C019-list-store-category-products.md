# C-019 Xem sản phẩm theo danh mục cửa hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-019](../../specs/functions.md#L143)                           |
| Tham chiếu nghiệp vụ       | U1; 1.26                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/stores/{storeId}/categories/{categoryId}/products`  |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- storeId, categoryId và cursor đề xuất.

### Response thành công

- Danh sách sản phẩm theo danh mục của gian hàng.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Danh mục không thuộc gian hàng.

### Quy tắc nghiệp vụ

- Chọn danh mục và xem các sản phẩm tương ứng của cửa hàng.
- Quan hệ giữa danh mục gian hàng và danh mục sàn TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
