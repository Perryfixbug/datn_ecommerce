# S-007 Đăng xuất

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-007](../../specs/functions.md#L243)                                                             |
| Tham chiếu nghiệp vụ       | U12; 1.79                                                                                          |
| Actor                      | Người bán                                                                                          |
| Method/path                | `POST /api/v1/auth/logout`                                                                         |
| Xác thực và quyền truy cập | Body JSON có refresh token tùy chọn. Header Bearer access token dùng khi cần thu hồi access token. |

### Request

- Body JSON `{ refreshToken? }`. Có thể gửi thêm header `Authorization: Bearer <accessToken>`.

### Response thành công

- `{ success: true }`.
- OpenAPI khai báo `200`. Handler POST hiện trả `201`.

### Lỗi

- 400 body sai schema.

### Quy tắc nghiệp vụ

- Kết thúc phiên đăng nhập.
- Thu hồi refresh token được gửi và vô hiệu hóa access token hợp lệ được gửi. Gọi lại được kiểm thử.

### Liên kết triển khai

- [OpenAPI dùng chung trong Shop](../../../packages/api-spec/generated/shop-openapi.yaml).
- [AuthController](../../../apps/api/src/modules/auth/auth.controller.ts) và [kiểm thử Auth HTTP](../../../apps/api/test/auth-http.spec.ts).
