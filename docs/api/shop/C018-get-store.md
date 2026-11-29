# C-018 Xem trang cửa hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-018](../../specs/functions.md#L142)                           |
| Tham chiếu nghiệp vụ       | U1; 1.26                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/stores/{storeId}`                                   |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- storeId.

### Response thành công

- Thông tin công khai, điểm đánh giá, danh mục và sản phẩm gian hàng.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Cửa hàng bị khóa, ngừng hoạt động hoặc không tồn tại.

### Quy tắc nghiệp vụ

- Trả thông tin công khai và tỷ lệ phản hồi của gian hàng. Tử số là số hội thoại có ít nhất một tin thật từ mỗi bên, mẫu số là số hội thoại có tin thật từ người mua. Bỏ tin tự động khỏi cả hai vế. Đề xuất trả `null` nếu mẫu số bằng 0.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
