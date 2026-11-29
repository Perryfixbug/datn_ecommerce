# C-031 Chọn địa chỉ nhận hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-031](../../specs/functions.md#L165)                                                                                     |
| Tham chiếu nghiệp vụ       | U5; 1.47                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `PATCH /api/v1/checkout/{checkoutId}/address`                                                                              |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- checkoutId và ID địa chỉ đã lưu.

### Response thành công

- Thông tin giao nhận và chi phí tính lại.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Địa chỉ không thuộc tài khoản hoặc checkout hết hiệu lực.

### Quy tắc nghiệp vụ

- Chọn địa chỉ đã lưu cho đơn đang đặt.
- checkoutId là phương án đề xuất, phụ thuộc mô hình checkout.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
