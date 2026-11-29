# Đối chiếu kiểm thử Shop API

| Mã hoặc nhóm    | Route                                                       | Kiểm thử hiện có                                                                                                             |
| --------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| C-001           | `POST /api/v1/auth/register`                                | Validation, giữ vai trò Buyer, từ chối email/điện thoại trùng và đăng nhập qua Auth chung.                                   |
| C-005           | `GET/PATCH /api/v1/me`                                      | Thiếu phiên, sai vai trò, từ chối trường ngoài hợp đồng và cập nhật đúng chủ hồ sơ.                                          |
| C-004           | `POST /auth/password-recovery`, `POST /auth/password-reset` | Gửi đúng email đăng ký, mã sai, dữ liệu xác nhận sai, OTP dùng một lần, thu hồi access token và đăng nhập bằng mật khẩu mới. |
| C-006, C-007    | `GET/POST /me/addresses`, `PATCH /me/addresses/{addressId}` | Hai tài khoản, danh sách rỗng, 34 tỉnh/thành, kiểm tra mã cấp xã thuộc tỉnh, đặt mặc định khi tạo và chặn sửa chéo.          |
| C-008, C-010    | `DELETE /me/addresses/{addressId}`, `POST /me/password`     | Chặn xóa địa chỉ mặc định hoặc khác chủ, kiểm tra mật khẩu cũ và xác nhận, thu hồi phiên.                                    |
| C-009           | `POST /api/v1/me/addresses/{addressId}/default`             | ID sai, ghi chéo bị từ chối, chỉ giữ một mặc định và gọi lặp.                                                                |
| C-003           | `POST /api/v1/auth/login`                                   | Validation, mật khẩu thật, tài khoản không hoạt động và response không lộ hash.                                              |
| C-011           | `POST /api/v1/auth/logout`                                  | Thu hồi phiên và từ chối access token đã bị vô hiệu hóa.                                                                     |
| Auth dùng chung | `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`          | Luân chuyển refresh token, token hết hạn và danh tính từ phiên.                                                              |
| Health          | `GET /api/v1/health`                                        | HTTP 200 và cấu trúc response qua AppModule.                                                                                 |

Nguồn gồm [Auth HTTP](../../../apps/api/test/auth-http.spec.ts), [trạng thái tài khoản](../../../apps/api/test/auth-account-status.spec.ts) và [Health](../../../apps/api/test/health.spec.ts). Suite Auth HTTP dùng mật khẩu và JWT thật với Prisma/Redis giả lập. Test HTTP hiện có xác nhận POST Auth trả `201` trong khi OpenAPI khai báo `200`.

[Buyer Account HTTP](../../../apps/api/test/buyer-account.spec.ts) chạy NestJS và JWT thật với Prisma/Redis giả lập. Tính cô lập của truy vấn PostgreSQL và cạnh tranh transaction còn cần kiểm thử trên DB test.
