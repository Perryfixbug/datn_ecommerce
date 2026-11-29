# C-008 Xóa địa chỉ

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Mã chức năng               | [C-008](../../specs/functions.md#L127)                                                                             |
| Tham chiếu nghiệp vụ       | U4; 1.42                                                                                                           |
| Actor                      | Người mua                                                                                                          |
| Method/path                | `DELETE /api/v1/me/addresses/{addressId}`                                                                          |
| Xác thực và quyền truy cập | Yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Hợp đồng API

HTTP 204 khi xóa thành công. HTTP 409 nếu là địa chỉ mặc định, HTTP 404 nếu địa chỉ không tồn tại hoặc thuộc tài khoản khác.

[Kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
