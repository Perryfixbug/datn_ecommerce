# S-011 Cập nhật danh mục hiển thị

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-011](../../specs/functions.md#L252) |
| Tham chiếu nghiệp vụ | U14; 1.82 |
| Actor | Người bán |
| Method/path | `PATCH /api/v1/seller/stores/{storeId}/appearance/categories` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Danh sách danh mục được chọn và thứ tự nếu có.

### Response thành công

- Danh mục hiển thị sau cập nhật.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Danh mục ngoài phạm vi hoặc ID trùng.

### Quy tắc nghiệp vụ

- Chọn/cập nhật danh mục xuất hiện trên giao diện cửa hàng.
- Chốt cách tham chiếu danh mục riêng và danh mục toàn sàn.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
