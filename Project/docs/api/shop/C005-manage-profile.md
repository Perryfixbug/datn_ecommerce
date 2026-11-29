# C-005 Cập nhật hồ sơ cá nhân

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [C-005](../../specs/functions.md#L124) |
| Tham chiếu nghiệp vụ | U4; 1.39 |
| Actor | Người mua |
| Method/path | `GET /api/v1/me`<br>`PATCH /api/v1/me` |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- PATCH chỉ nhận trường hồ sơ được phép sửa.

### Response thành công

- Hồ sơ của tài khoản hiện tại.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Trường không hợp lệ.

### Quy tắc nghiệp vụ

- Xem, chỉnh sửa thông tin hồ sơ theo biểu mẫu tài khoản.
- GET /auth/me hiện trả danh tính phiên; phạm vi trường hồ sơ và quyền sửa TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
