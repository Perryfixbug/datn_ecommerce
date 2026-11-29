# S-001 Đăng ký người bán

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-001](../../specs/functions.md#L237) |
| Tham chiếu nghiệp vụ | U12; 1.73 |
| Actor | Người bán |
| Method/path | `POST /api/v1/seller/auth/register` |
| Xác thực và quyền truy cập | Luồng đăng ký công khai, vai trò người bán do endpoint xác định. |

### Request

- Body dự kiến `email`, `phone` và `password`. Trường xác nhận mật khẩu dùng ở form.

### Response thành công

- Tài khoản và bước tiếp theo của hồ sơ.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Email trùng hoặc thiếu trường bắt buộc.

### Quy tắc nghiệp vụ

- Tạo tài khoản người bán và cho đăng nhập bằng Auth dùng chung sau đăng ký. Bỏ xác minh và OTP đăng ký. Quyền bán được mở theo kết quả duyệt của từng gian hàng.

### Đối chiếu thiết kế

- Form có email, điện thoại, mật khẩu và xác nhận mật khẩu. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=28-430)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
