# C-010 Đổi mật khẩu

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Mã chức năng               | [C-010](../../specs/functions.md#L129)                                                                             |
| Tham chiếu nghiệp vụ       | U4; 1.44                                                                                                           |
| Actor                      | Người mua                                                                                                          |
| Method/path                | `POST /api/v1/me/password`                                                                                         |
| Xác thực và quyền truy cập | Yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Hợp đồng API

Gửi currentPassword, newPassword và confirmPassword. Thành công trả HTTP 204 và thu hồi các phiên hiện có.

[Kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
