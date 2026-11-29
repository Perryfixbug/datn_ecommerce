# C-016 Lọc kết quả tìm kiếm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-016](../../specs/functions.md#L140)                           |
| Tham chiếu nghiệp vụ       | U1; 1.25                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/search`                                             |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- Sản phẩm lọc theo giá, mã tỉnh/thành nơi đặt gian hàng và tồn kho. Gian hàng lọc theo mã tỉnh/thành. Thống nhất tên query trong TypeSpec.

### Response thành công

- Danh sách kết quả sau lọc.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Khoảng giá đảo ngược hoặc giá trị lọc sai.

### Quy tắc nghiệp vụ

- Chỉ nhận mã chuỗi thuộc danh mục 34 đơn vị cấp tỉnh theo R-02. Từ chối khoảng giá đảo ngược hoặc mã tỉnh/thành ngoài danh mục.

### Đối chiếu thiết kế

- Bộ lọc sản phẩm có tồn kho và khoảng giá. Tỉnh/thành dùng danh mục mã chính thức. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=183-10497)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
