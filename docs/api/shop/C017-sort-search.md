# C-017 Sắp xếp kết quả tìm kiếm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-017](../../specs/functions.md#L141)                           |
| Tham chiếu nghiệp vụ       | U1; 1.25                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/search`                                             |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- Query sắp xếp giá tăng/giảm.

### Response thành công

- Danh sách kết quả đã sắp xếp.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Giá trị sắp xếp không hợp lệ.

### Quy tắc nghiệp vụ

- Sắp xếp theo giá tăng hoặc giảm.
- Chốt tiêu chí phụ ổn định khi trùng giá trước khi định nghĩa cursor.

### Đối chiếu thiết kế

- Mặc định liên quan nhất xuất hiện trên Figma. Điều kiện xếp hạng và quan hệ với sắp xếp giá xem R-02. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=183-10497)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
