# S-006 Khôi phục mật khẩu

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-006](../../specs/functions.md#L242) |
| Tham chiếu nghiệp vụ | U12; 1.78 |
| Actor | Người bán |
| Method/path | `POST /api/v1/seller/auth/password-recovery`<br>`POST /api/v1/seller/auth/password-reset` |
| Xác thực và quyền truy cập | Luồng công khai dự kiến. Cơ chế xác minh email cần chốt. |

### Request

- Email ở bước yêu cầu, mã và mật khẩu mới ở bước đặt lại.

### Response thành công

- Kết quả tiếp nhận hoặc đặt lại mật khẩu.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Mã sai, hết hạn hoặc đã dùng.

### Quy tắc nghiệp vụ

- Nhận mã xác nhận, xác thực và đặt lại mật khẩu.
- Chốt cơ chế gửi mã, giới hạn thử và thu hồi phiên.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
