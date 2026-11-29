# Đối chiếu kiểm thử Shop API

| Mã hoặc nhóm | Route | Kiểm thử hiện có |
| --- | --- | --- |
| C-003 | `POST /api/v1/auth/login` | Validation, mật khẩu thật, tài khoản không hoạt động và response không lộ hash. |
| C-011 | `POST /api/v1/auth/logout` | Thu hồi phiên và từ chối access token đã bị vô hiệu hóa. |
| Auth dùng chung | `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me` | Luân chuyển refresh token, token hết hạn và danh tính từ phiên. |
| Health | `GET /api/v1/health` | HTTP 200 và cấu trúc response qua AppModule. |

Nguồn gồm [Auth HTTP](../../../apps/api/test/auth-http.spec.ts), [trạng thái tài khoản](../../../apps/api/test/auth-account-status.spec.ts) và [Health](../../../apps/api/test/health.spec.ts). Suite Auth HTTP dùng mật khẩu và JWT thật với Prisma/Redis giả lập. Test HTTP hiện có xác nhận POST Auth trả `201` trong khi OpenAPI khai báo `200`.

Các mã còn lại có tài liệu thiết kế. Chưa có kiểm thử HTTP cho các operation tương ứng.
