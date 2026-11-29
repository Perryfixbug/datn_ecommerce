# S-019 Xóa biến thể

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-019](../../specs/functions.md#L265) |
| Tham chiếu nghiệp vụ | U11; 1.72; YC toàn vẹn |
| Actor | Người bán |
| Method/path | `DELETE /api/v1/seller/stores/{storeId}/products/{productId}/variants/{variantId}` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- productId và variantId.

### Response thành công

- Kết quả gỡ khỏi lựa chọn bán.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Biến thể ngoài phạm vi hoặc đang có ràng buộc.

### Quy tắc nghiệp vụ

- Loại khỏi lựa chọn kinh doanh, bảo toàn thông tin giao dịch cũ.
- Giữ snapshot giao dịch. Chốt trường hợp biến thể cuối hoặc có đơn đang xử lý.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
