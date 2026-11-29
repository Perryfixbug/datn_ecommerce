# S-017 Cập nhật giá và tồn kho

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-017](../../specs/functions.md#L263) |
| Tham chiếu nghiệp vụ | U11; 1.70 |
| Actor | Người bán |
| Method/path | `PATCH /api/v1/seller/stores/{storeId}/products/{productId}/variants/{variantId}` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Giá và tồn kho thay đổi.

### Response thành công

- Giá và tồn kho sau cập nhật.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Giá/tồn âm hoặc biến thể sai sản phẩm.

### Quy tắc nghiệp vụ

- Sửa giá/tồn kho biến thể; các giá trị phải lớn hơn hoặc bằng 0.
- Chốt cách cập nhật tồn cùng lúc giữ hoặc giải phóng tồn cho đơn.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
