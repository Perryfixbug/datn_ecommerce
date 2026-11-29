# S-022 Sửa danh mục

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-022](../../specs/functions.md#L273) |
| Tham chiếu nghiệp vụ | U13; 1.112 |
| Actor | Người bán |
| Method/path | `PATCH /api/v1/seller/stores/{storeId}/catalog/categories/{categoryId}` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Tên, danh mục cha và thay đổi danh sách sản phẩm theo hợp đồng.

### Response thành công

- Danh mục sau cập nhật.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Tên sai hoặc danh mục/sản phẩm ngoài phạm vi.

### Quy tắc nghiệp vụ

- Chỉ sửa danh mục thuộc gian hàng. Chặn chu trình, quá hai cấp hoặc chuyển sang cha thuộc gian hàng khác. Quy tắc tên trùng và breadcrumb chính còn cần chốt.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
