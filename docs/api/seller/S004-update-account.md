# S-004 Cập nhật tài khoản

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-004](../../specs/functions.md#L240)                                                                            |
| Tham chiếu nghiệp vụ       | U12; 1.76                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/me`<br>`PATCH /api/v1/seller/me`                                                              |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

GET và PATCH trả HTTP 200 với ID, tên, email, số điện thoại, `birthDate` và `gender` (null khi chưa khai báo) của người bán đang đăng nhập. PATCH nhận `name` từ 1 đến 100 ký tự, cùng `birthDate`/`gender` tùy chọn theo quy tắc của [C-005](../shop/C005-manage-profile.md): ngày sinh trước hôm nay (giờ Việt Nam), không trước 1900-01-01; không gửi thì giữ nguyên, `null` thì xóa. Bearer token của vai trò khác bị từ chối.

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
