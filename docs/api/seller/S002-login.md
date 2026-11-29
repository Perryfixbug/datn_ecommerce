# S-002 Đăng nhập

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                            |
| -------------------------- | --------------------------------------------------- |
| Mã chức năng               | [S-002](../../specs/functions.md#L238)              |
| Tham chiếu nghiệp vụ       | U12; 1.74                                           |
| Actor                      | Người bán                                           |
| Method/path                | `POST /api/v1/auth/login`                           |
| Xác thực và quyền truy cập | Email và mật khẩu. Response chứa vai trò tài khoản. |

### Request

- Body JSON `{ email, password }`.

### Response thành công

- `{ accessToken, refreshToken, user }`. Trường `user.role` cho biết vai trò tài khoản.
- OpenAPI khai báo `200`. Handler POST hiện trả `201`.

### Lỗi

- 400 dữ liệu sai hoặc 401 thông tin sai/tài khoản không hoạt động.

### Quy tắc nghiệp vụ

- Xác thực email/mật khẩu để vào kênh người bán.
- Route dùng chung. Cổng người bán cần kiểm tra vai trò và quyền riêng sau đăng nhập.

### Liên kết triển khai

- [OpenAPI dùng chung trong Shop](../../../packages/api-spec/generated/shop-openapi.yaml).
- [AuthController](../../../apps/api/src/modules/auth/auth.controller.ts) và [kiểm thử Auth HTTP](../../../apps/api/test/auth-http.spec.ts).
