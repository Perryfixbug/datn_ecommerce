# S-005 Đổi mật khẩu

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-005](../../specs/functions.md#L241) |
| Tham chiếu nghiệp vụ | U12; 1.77 |
| Actor | Người bán |
| Method/path | `POST /api/v1/seller/me/password` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Mật khẩu mới và thông tin xác thực cho luồng đổi mật khẩu.

### Response thành công

- Kết quả đổi mật khẩu.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Xác thực thất bại hoặc mật khẩu sai chính sách.

### Quy tắc nghiệp vụ

- Thay mật khẩu theo bước xác thực của luồng.
- Chốt thu hồi phiên và quy tắc mật khẩu.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
