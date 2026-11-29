# S-013 Thêm sản phẩm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-013](../../specs/functions.md#L259) |
| Tham chiếu nghiệp vụ | U11; 1.66 |
| Actor | Người bán |
| Method/path | `POST /api/v1/seller/stores/{storeId}/products` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Thông tin, danh mục, thông số, thẻ, ảnh và ít nhất một biến thể.

### Response thành công

- Sản phẩm vừa tạo và trạng thái hiển thị. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Gian hàng chưa duyệt hoặc dữ liệu/ảnh/biến thể không hợp lệ.

### Quy tắc nghiệp vụ

- Gian hàng phải có quyền bán. Kiểm tra thông tin bắt buộc, danh mục, ảnh và ít nhất một biến thể. Sản phẩm đủ điều kiện tự đăng bán, Admin xử lý báo cáo và khóa theo R-08.

### Đối chiếu thiết kế

- Đề xuất tham chiếu đúng một danh mục sàn do A-017 quản trị, nhiều danh mục shop thuộc cùng gian hàng, ảnh sản phẩm, thông số và danh sách biến thể. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-12617)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
