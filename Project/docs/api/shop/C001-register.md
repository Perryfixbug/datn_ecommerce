# C-001 Đăng ký tài khoản

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [C-001](../../specs/functions.md#L120) |
| Tham chiếu nghiệp vụ | U4; 1.36 |
| Actor | Người mua |
| Method/path | `POST /api/v1/auth/register` |
| Xác thực và quyền truy cập | Đăng ký công khai theo R-01. |

### Request

- Body dự kiến `email`, `phone` và `password`. Trường xác nhận mật khẩu dùng ở form.

### Response thành công

- Kết quả tạo tài khoản. Sau khi thành công, frontend chuyển sang đăng nhập. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Email không hợp lệ hoặc đã tồn tại.

### Quy tắc nghiệp vụ

- Tạo tài khoản người mua nếu dữ liệu hợp lệ và email chưa dùng. Người mua đăng nhập bằng Auth dùng chung sau đăng ký. Luồng đăng ký bỏ xác minh và OTP theo R-01.

### Đối chiếu thiết kế

- Form có email, điện thoại, mật khẩu và xác nhận mật khẩu. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=28-258)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
