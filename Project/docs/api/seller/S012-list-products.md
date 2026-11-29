# S-012 Xem danh sách sản phẩm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-012](../../specs/functions.md#L258) |
| Tham chiếu nghiệp vụ | U11; 1.65 |
| Actor | Người bán |
| Method/path | `GET /api/v1/seller/stores/{storeId}/products` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Cursor và bộ lọc trạng thái đề xuất.

### Response thành công

- Danh sách sản phẩm của gian hàng có ID, tên, số biến thể, giá, tồn và trạng thái. Frontend hiện đọc `items` và `nextCursor`. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Cursor hoặc bộ lọc không hợp lệ.

### Quy tắc nghiệp vụ

- Hiển thị sản phẩm thuộc gian hàng.

### Đối chiếu thiết kế

- Màn hình dùng tìm tên/SKU, lọc danh mục, hết hàng/hiện/ẩn/khóa, tổng tồn và số đã bán. Scope Excel và SKU xem R-08. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-11919)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
