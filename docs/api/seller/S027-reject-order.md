# S-027 Từ chối đơn

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-027](../../specs/functions.md#L283)                                                                            |
| Tham chiếu nghiệp vụ       | U9; 1.59                                                                                                          |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/rejection`                                                 |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- orderId, storeId và lý do bắt buộc.

### Response thành công

- Đơn đã hủy và trạng thái hoàn tiền nếu có.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Thiếu lý do, sai trạng thái hoặc xung đột.

### Quy tắc nghiệp vụ

- Bắt buộc lý do. Chỉ hủy đơn shop tương ứng, giữ các đơn shop khác. Hoàn tồn và tiền đã thu đúng một lần, COD về Ví Anhà và VNPay về giao dịch gốc. Luồng hoàn từ thanh toán ví còn cần chốt.

### Đối chiếu thiết kế

- Figma yêu cầu lý do từ chối. Đề xuất bảo toàn tính nhất quán với hủy của Buyer và tách kết quả tài chính. Xem R-03. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=385-16282)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
