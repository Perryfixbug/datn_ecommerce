# C-011 Đăng xuất

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                      |
| -------------------------- | ------------------------------------------------------------- |
| Mã chức năng               | [C-011](../../specs/functions.md#L130)                        |
| Tham chiếu nghiệp vụ       | U4; 1.45                                                      |
| Actor                      | Người mua                                                     |
| Method/path                | `POST /api/v1/auth/logout`                                    |
| Xác thực và quyền truy cập | Refresh token hoặc Bearer access token tùy token cần thu hồi. |

### Request

- Body `{ refreshToken? }`; Bearer access token tùy chọn.

### Response thành công

- `{ success: true }`.
- OpenAPI khai báo `200`. Controller hiện trả `201` theo mặc định của NestJS cho POST.

### Lỗi

- 400 body sai schema.

### Quy tắc nghiệp vụ

- Kết thúc phiên đăng nhập người mua.
- Vô hiệu hóa refresh token được gửi và đưa access token được gửi vào blacklist nếu hợp lệ.

### Liên kết triển khai

- [TypeSpec Shop](../../../packages/api-spec/typespec/shop.tsp) và [OpenAPI Shop](../../../packages/api-spec/generated/shop-openapi.yaml).
- [AuthController](../../../apps/api/src/modules/auth/auth.controller.ts) và [kiểm thử HTTP](../../../apps/api/test/auth-http.spec.ts).
