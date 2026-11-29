# S-016 Thêm biến thể

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-016](../../specs/functions.md#L262) |
| Tham chiếu nghiệp vụ | U11; 1.69 |
| Actor | Người bán |
| Method/path | `POST /api/v1/seller/stores/{storeId}/products/{productId}/variants` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Tổ hợp phân loại, giá và tồn kho.

### Response thành công

- Biến thể mới.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Trùng tổ hợp phân loại hoặc sản phẩm ngoài phạm vi.

### Quy tắc nghiệp vụ

- Nhập phân loại, giá và tồn kho; chặn biến thể trùng phân loại.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
