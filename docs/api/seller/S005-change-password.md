# S-005 Đổi mật khẩu

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-005](../../specs/functions.md#L241)                                                                            |
| Tham chiếu nghiệp vụ       | U12; 1.77                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/me/password`                                                                                 |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

Gửi `currentPassword`, `newPassword` và `confirmPassword`. HTTP 204 khi thành công và hệ thống thu hồi các phiên hiện có. HTTP 400 nếu mật khẩu cũ sai hoặc xác nhận không khớp.

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
