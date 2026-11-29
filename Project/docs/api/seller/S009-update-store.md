# S-009 Cập nhật thông tin cửa hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-009](../../specs/functions.md#L250) |
| Tham chiếu nghiệp vụ | U14; 1.80 |
| Actor | Người bán |
| Method/path | `PATCH /api/v1/seller/stores/{storeId}` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Tên, mô tả và tham chiếu avatar.

### Response thành công

- Thông tin gian hàng sau cập nhật.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Tên trống hoặc ảnh không hợp lệ.

### Quy tắc nghiệp vụ

- Sửa avatar, tên, mô tả; chặn tên trống và ảnh không hợp lệ.
- Chốt trường có thể sửa trước/sau duyệt và giới hạn ảnh.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
