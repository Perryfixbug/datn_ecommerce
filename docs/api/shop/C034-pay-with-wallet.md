# C-034 Thanh toán bằng ví

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-034](../../specs/functions.md#L168)                                                                                     |
| Tham chiếu nghiệp vụ       | U5; U7; 1.50                                                                                                               |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/checkout/payments/wallet`                                                                                    |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Tham chiếu checkout. Backend lấy ví người mua từ phiên hiện tại. Yêu cầu xác thực bổ sung của giao dịch ví còn cần chốt trong hợp đồng.

### Response thành công

- Trạng thái thanh toán và tham chiếu giao dịch.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Ví khóa, xác thực sai hoặc thiếu số dư.

### Quy tắc nghiệp vụ

- Bản dev dùng số dư khả dụng từ hoàn COD để trả toàn bộ checkout. Nếu thiếu, trả lỗi số dư và giữ COD hoặc VNPay là lựa chọn.
- Kiểm tra lại tổng tiền và số dư tại thời điểm ghi nợ. Ghi nợ và ghi nhận thanh toán nhất quán, mỗi lần checkout chỉ ghi nợ một lần khi gửi lại.
- Người mua không rút số dư về ngân hàng. Nạp tiền và thanh toán kết hợp ngoài phạm vi dev. [Quyết định R-09](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026)

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
