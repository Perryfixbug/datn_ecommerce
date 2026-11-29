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

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
