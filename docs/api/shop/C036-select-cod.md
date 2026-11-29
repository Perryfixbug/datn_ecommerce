# C-036 Thanh toán khi nhận hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-036](../../specs/functions.md#L170)                                                                                     |
| Tham chiếu nghiệp vụ       | U5; 1.52                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/checkout/payments/cod`                                                                                       |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Tham chiếu checkout.

### Response thành công

- Phương thức COD được ghi nhận cho checkout.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Đơn hoặc địa chỉ không đủ điều kiện.

### Quy tắc nghiệp vụ

- Chọn COD và ghi nhận phương thức thanh toán.
- Điều kiện COD, phí và cách ghi nhận cần chốt.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
