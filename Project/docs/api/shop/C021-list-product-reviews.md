# C-021 Xem đánh giá sản phẩm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-021](../../specs/functions.md#L150)                           |
| Tham chiếu nghiệp vụ       | U2; 1.28                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/products/{productId}/reviews`                       |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- productId và cursor đề xuất.

### Response thành công

- Danh sách đánh giá công khai gồm sao và nhận xét.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Sản phẩm không công khai hoặc cursor sai.

### Quy tắc nghiệp vụ

- Xem số sao và nhận xét của người mua.

### Đối chiếu thiết kế

- Đề xuất lọc số sao bên cạnh cursor và trả thống kê sao để hiển thị bộ lọc. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=82-5095)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
