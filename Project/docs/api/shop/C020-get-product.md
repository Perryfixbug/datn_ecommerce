# C-020 Xem chi tiết sản phẩm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-020](../../specs/functions.md#L149)                           |
| Tham chiếu nghiệp vụ       | U2; 1.27                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/products/{productId}`                               |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- productId.

### Response thành công

- Tên, giá, ảnh, mô tả và thông số kỹ thuật.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Sản phẩm không tồn tại hoặc không còn công khai.

### Quy tắc nghiệp vụ

- Công bố sản phẩm đủ thông tin khi gian hàng có quyền bán và sản phẩm được hiển thị. Sản phẩm bị khóa hoặc ẩn không xuất hiện ở mặt công khai. Breadcrumb đi theo cây danh mục sàn rồi nối tối đa hai cấp danh mục shop.

### Đối chiếu thiết kế

- Dùng trạng thái công khai của gian hàng và sản phẩm theo R-07/R-08. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=65-6537)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
