# C-003 Đăng nhập

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                   |
| -------------------------- | ------------------------------------------ |
| Mã chức năng               | [C-003](../../specs/functions.md#L122)     |
| Tham chiếu nghiệp vụ       | U4; 1.37                                   |
| Actor                      | Người mua                                  |
| Method/path                | `POST /api/v1/auth/login`                  |
| Xác thực và quyền truy cập | Xác thực tài khoản bằng email và mật khẩu. |

### Request

- Body `{ email, password }`.

### Response thành công

- `{ accessToken, refreshToken, user }`.
- OpenAPI khai báo `200`. Controller hiện trả `201` theo mặc định của NestJS cho POST.

### Lỗi

- 400 dữ liệu sai; 401 thông tin sai hoặc tài khoản không hoạt động.

### Quy tắc nghiệp vụ

- Xác thực email/mật khẩu, xử lý thông tin không đúng.

### Liên kết triển khai

- [TypeSpec Shop](../../../packages/api-spec/typespec/shop.tsp) và [OpenAPI Shop](../../../packages/api-spec/generated/shop-openapi.yaml).
- [AuthController](../../../apps/api/src/modules/auth/auth.controller.ts) và [kiểm thử HTTP](../../../apps/api/test/auth-http.spec.ts).
