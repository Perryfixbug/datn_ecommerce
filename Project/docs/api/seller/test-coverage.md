# Đối chiếu kiểm thử Seller API

| Mã hoặc nhóm | Route | Kiểm thử hiện có |
| --- | --- | --- |
| S-002 | `POST /api/v1/auth/login` | Kiểm tra đầu vào, mật khẩu, vai trò tài khoản và lỗi lưu phiên. |
| S-007 | `POST /api/v1/auth/logout` | Thu hồi refresh token và access token, gọi lại không tạo lỗi. |
| Auth dùng chung | `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me` | Luân chuyển refresh token, từ chối token cũ hoặc hết hạn, xác thực danh tính phiên. |

[Suite Auth HTTP](../../../apps/api/test/auth-http.spec.ts) dùng mật khẩu và JWT thật với Prisma/Redis giả lập. Kịch bản đăng nhập thành công dùng fixture `NguoiMua`. Quyền riêng của người bán và các handler nghiệp vụ Seller chưa có suite tương ứng. Test hiện có ghi nhận các route Auth POST trả `201` và OpenAPI khai báo `200`.
