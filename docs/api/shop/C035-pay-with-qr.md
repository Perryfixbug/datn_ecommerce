# C-035 Thanh toán chuyển khoản QR

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-035](../../specs/functions.md#L169)                                                                                     |
| Tham chiếu nghiệp vụ       | U5; 1.51                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/checkout/payments/qr`                                                                                        |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Tham chiếu checkout.

### Response thành công

- Phiên thanh toán VNPay sandbox, tham chiếu giao dịch và URL thanh toán do backend cấp. Cần chốt route QR riêng hay URL được trả trực tiếp khi tạo đơn. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Phiên hết hạn hoặc thanh toán thất bại.

### Quy tắc nghiệp vụ

- Backend xác thực chữ ký và đối chiếu giao dịch khi nhận IPN. URL quay về chỉ phục vụ điều hướng. Dùng truy vấn khi kết quả chưa rõ. Hoàn về giao dịch nguồn theo R-09.
- Người mua bấm quay lại từ VNPay khi chưa trả tiền: đơn vẫn Chờ thanh toán tới hạn 15 phút. Ở chi tiết đơn có hai thao tác (R-20):
  - `POST /api/v1/orders/{orderId}/payment` tạo lại link VNPay cho đúng đơn, giữ `vnp_TxnRef` và hạn cũ. Quá hạn thì hủy đơn và trả 409 `PAYMENT_EXPIRED`; đơn không còn chờ thì 409 `PAYMENT_NOT_PENDING`; thiếu cấu hình thì 503 `PAYMENT_UNAVAILABLE`.
  - `POST /api/v1/orders/{orderId}/payment/cancellation` hủy đơn (người hủy là người mua), trả tồn, gỡ lượt voucher, đưa sản phẩm về giỏ; trả 204, gọi lặp vẫn 204.
- Rủi ro còn lại: nếu người mua vẫn giữ tab VNPay cũ và thanh toán sau khi đã tự hủy, IPN trả `02` và đơn không được khôi phục; cần đối soát thủ công.

### Liên kết triển khai

- TypeSpec: `packages/api-spec/typespec/shop-checkout.tsp` (`CheckoutOrders.resumePayment`, `cancelPayment`).
- API: `apps/api/src/modules/shop-checkout/vnpay-payment.service.ts`; kiểm thử `apps/api/test/shop-checkout.spec.ts`.
- Storefront: khối chờ thanh toán trong `apps/storefront/components/anha-buyer-orders.tsx`.
