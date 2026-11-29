# S-015 Xóa sản phẩm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-015](../../specs/functions.md#L261) |
| Tham chiếu nghiệp vụ | U11; 1.68 |
| Actor | Người bán |
| Method/path | `DELETE /api/v1/seller/stores/{storeId}/products/{productId}` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- productId.

### Response thành công

- Kết quả xóa mềm.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Sản phẩm ngoài phạm vi hoặc có đơn chưa hoàn tất.

### Quy tắc nghiệp vụ

- Xác nhận xóa mềm, ẩn khỏi sàn nhưng giữ đơn cũ; chặn nếu có đơn chưa hoàn tất.
- Giữ dữ liệu giao dịch và xử lý nhất quán với đơn tạo đồng thời.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
