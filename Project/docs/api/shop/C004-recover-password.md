# C-004 Khôi phục mật khẩu

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [C-004](../../specs/functions.md#L123) |
| Tham chiếu nghiệp vụ | U4; 1.38 |
| Actor | Người mua |
| Method/path | `POST /api/v1/auth/password-recovery`<br>`POST /api/v1/auth/password-reset` |
| Xác thực và quyền truy cập | Luồng xác minh email; không cần phiên hiện có. |

### Request

- Khởi tạo bằng email; đặt lại bằng mã xác nhận và mật khẩu mới.

### Response thành công

- Kết quả tiếp nhận hoặc đổi mật khẩu.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Mã sai hoặc hết hạn.

### Quy tắc nghiệp vụ

- Nhận mã xác nhận, xác thực mã và đặt lại mật khẩu.
- Các bước xác thực, thu hồi phiên và provider email TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
