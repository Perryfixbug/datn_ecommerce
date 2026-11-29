# S-006 Khôi phục mật khẩu

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-006](../../specs/functions.md#L242)                                                    |
| Tham chiếu nghiệp vụ       | U12; 1.78                                                                                 |
| Actor                      | Người bán                                                                                 |
| Method/path                | `POST /api/v1/seller/auth/password-recovery`<br>`POST /api/v1/seller/auth/password-reset` |
| Xác thực và quyền truy cập | Luồng công khai dự kiến. Cơ chế xác minh email cần chốt.                                  |

### Hợp đồng API

Yêu cầu bằng email và nhận HTTP 202. Hệ thống gửi OTP đến email đăng ký của người bán đang hoạt động. Đặt lại bằng email, OTP, mật khẩu mới và xác nhận; thành công trả HTTP 204 và thu hồi phiên. Mã gồm 6 chữ số, hiệu lực 10 phút, dùng một lần và tối đa 5 lần nhập sai. API gửi mã trả HTTP 503 khi SMTP chưa cấu hình.

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
