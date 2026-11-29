# S-026 Xác nhận đơn

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-026](../../specs/functions.md#L282)                                                                            |
| Tham chiếu nghiệp vụ       | U9; 1.58                                                                                                          |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/confirmation`                                              |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- orderId, storeId và phiên bản nếu hợp đồng yêu cầu.

### Response thành công

- Đơn chuyển sang chờ lấy hàng.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Đơn đã hủy hoặc có cập nhật đồng thời.

### Quy tắc nghiệp vụ

- Xác nhận đơn shop thuộc quyền, kiểm tra trạng thái đồng thời với hủy phía Buyer. Ghi nhật ký và thông báo sau khi cập nhật thành công.

### Đối chiếu thiết kế

- Figma hiển thị bước xác nhận. Đề xuất chỉ cho chuyển trạng thái đơn shop hợp lệ, gửi thông báo sau khi ghi thành công. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=385-16271)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
