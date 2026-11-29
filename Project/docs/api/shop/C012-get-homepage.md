# C-012 Xem trang chủ

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-012](../../specs/functions.md#L136)                           |
| Tham chiếu nghiệp vụ       | U1; 1.23                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/homepage`                                           |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- Đề xuất cursor cho danh sách nổi bật; kịch bản 30 sản phẩm mỗi trang.

### Response thành công

- Nội dung đã xuất bản và danh sách sản phẩm nổi bật.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Cursor không hợp lệ.

### Quy tắc nghiệp vụ

- Xem thành phần trang chủ, sản phẩm nổi bật và phân trang; kịch bản hiển thị 30 sản phẩm mỗi trang.
- API quản trị đã có dữ liệu draft/published; bề mặt Shop chỉ dự kiến dùng bản xuất bản.

### Đối chiếu thiết kế

- Chỉ dùng cấu hình đã publish của Admin A-018–A-028. Dữ liệu sản phẩm nổi bật phải tuân theo trạng thái công khai. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=45-519)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
