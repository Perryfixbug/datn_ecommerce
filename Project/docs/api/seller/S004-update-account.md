# S-004 Cập nhật tài khoản

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-004](../../specs/functions.md#L240) |
| Tham chiếu nghiệp vụ | U12; 1.76 |
| Actor | Người bán |
| Method/path | `GET /api/v1/seller/me`<br>`PATCH /api/v1/seller/me` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- PATCH nhận trường hồ sơ được phép chỉnh sửa.

### Response thành công

- Hồ sơ tài khoản hiện tại.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Trường không hợp lệ.

### Quy tắc nghiệp vụ

- Xem và sửa thông tin tài khoản người bán.
- GET /auth/me có sẵn để đọc danh tính phiên. Trường hồ sơ được sửa cần chốt.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
