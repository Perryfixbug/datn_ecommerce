# C-032 Thêm địa chỉ khi đặt hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-032](../../specs/functions.md#L166)                                                                                     |
| Tham chiếu nghiệp vụ       | U5; 1.48                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/me/addresses`<br>`PATCH /api/v1/checkout/{checkoutId}/address`                                               |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Thông tin địa chỉ mới và lựa chọn địa chỉ cho checkout.

### Response thành công

- Địa chỉ áp dụng cho đơn dự kiến.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Địa chỉ không hợp lệ hoặc không thể giao.

### Quy tắc nghiệp vụ

- Nhập địa chỉ mới và sử dụng cho đơn.
- Chốt việc tự lưu vào sổ địa chỉ và ranh giới giữa hai thao tác.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
