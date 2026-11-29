# C-004 Khôi phục mật khẩu

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                    |
| -------------------------- | --------------------------------------------------------------------------- |
| Mã chức năng               | [C-004](../../specs/functions.md#L123)                                      |
| Tham chiếu nghiệp vụ       | U4; 1.38                                                                    |
| Actor                      | Người mua                                                                   |
| Method/path                | `POST /api/v1/auth/password-recovery`<br>`POST /api/v1/auth/password-reset` |
| Xác thực và quyền truy cập | Luồng xác minh email; không cần phiên hiện có.                              |

### Request

- `POST /api/v1/auth/password-recovery` nhận `email` và trả HTTP 202. Hệ thống chỉ gửi mã về email đăng ký của tài khoản người mua đang hoạt động. Mỗi email có thể yêu cầu lại sau 60 giây. Mỗi IP tối đa 20 yêu cầu trong 10 phút. Khi SMTP chưa cấu hình, API trả HTTP 503.
- `POST /api/v1/auth/password-reset` nhận `email`, `otp`, `newPassword` và `confirmPassword`. Thành công trả HTTP 204 và thu hồi các phiên đang có.

### Lỗi và thời hạn

- HTTP 400 nếu mã sai, đã hết hạn, đã dùng hoặc mật khẩu xác nhận không khớp. HTTP 409 nếu tài khoản đổi mật khẩu đồng thời.
- OTP gồm 6 chữ số, hiệu lực 10 phút, dùng một lần và bị vô hiệu hóa sau 5 lần nhập sai. Mã mới thay mã đã gửi trước đó.

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/buyer-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
