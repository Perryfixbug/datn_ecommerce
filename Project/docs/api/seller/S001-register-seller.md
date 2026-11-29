# S-001 Đăng ký người bán

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [S-001](../../specs/functions.md#L237)                           |
| Tham chiếu nghiệp vụ       | U12; 1.73                                                        |
| Actor                      | Người bán                                                        |
| Method/path                | `POST /api/v1/seller/auth/register`                              |
| Xác thực và quyền truy cập | Luồng đăng ký công khai, vai trò người bán do endpoint xác định. |

### Hợp đồng API

Gửi `email`, `phone` và `password`. HTTP 201 trả tài khoản với vai trò `NguoiBan`. HTTP 400 khi đầu vào sai và HTTP 409 khi trùng email hoặc số điện thoại trong cùng vai trò. Đăng nhập bằng Auth dùng chung. Quyền kinh doanh được xét theo gian hàng.

### Đối chiếu thiết kế

- Form có email, điện thoại, mật khẩu và xác nhận mật khẩu. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=28-430)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
