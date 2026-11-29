# S-020 Xem danh mục

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-020](../../specs/functions.md#L271) |
| Tham chiếu nghiệp vụ | U13; 1.110 |
| Actor | Người bán |
| Method/path | `GET /api/v1/seller/stores/{storeId}/catalog/categories` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Cursor đề xuất.

### Response thành công

- Danh mục riêng và số sản phẩm mỗi mục.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Cursor không hợp lệ.

### Quy tắc nghiệp vụ

- Hiển thị danh mục kèm số sản phẩm của từng mục.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
