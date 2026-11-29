# C-037 Xác nhận đặt hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-037](../../specs/functions.md#L171)                                                                                     |
| Tham chiếu nghiệp vụ       | U5; 1.46                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/orders`                                                                                                      |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Tham chiếu báo giá, phương thức thanh toán và khóa idempotency. Frontend hiện thử body `checkoutId`, `paymentMethod` và header `Idempotency-Key`.

### Response thành công

- Đơn chính và các đơn shop, kèm tình trạng tạo đơn và thanh toán riêng. Có tham chiếu thanh toán cho VNPay nếu hợp đồng chốt trả tại bước này. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Thiếu tồn kho, ưu đãi không còn hợp lệ hoặc thanh toán thất bại.

### Quy tắc nghiệp vụ

- Một lần checkout tạo một đơn chính và một đơn con theo từng shop. Lưu phí, voucher và ghi chú theo shop. Kiểm tra lại báo giá và số dư/tồn khi xác nhận. Retry phải trả kết quả cũ hoặc lỗi xung đột phù hợp.

### Đối chiếu thiết kế

- Đề xuất trả mã đơn chính cùng danh sách mã đơn shop, phân biệt kết quả tạo đơn với kết quả thanh toán. Xem R-03. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=89-5959)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
