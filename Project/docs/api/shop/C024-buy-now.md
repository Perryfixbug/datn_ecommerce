# C-024 Mua ngay

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-024](../../specs/functions.md#L153)                                                                                     |
| Tham chiếu nghiệp vụ       | U2; 1.31                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/checkout/preview`                                                                                            |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Sản phẩm, biến thể và số lượng mua ngay.

### Response thành công

- Thông tin đặt hàng dự kiến.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Biến thể không khả dụng hoặc thiếu tồn kho.

### Quy tắc nghiệp vụ

- Chuyển sản phẩm đã chọn sang đặt hàng; kiểm tra đăng nhập và tồn kho.
- Đề xuất dùng chung C-030; chốt mô hình checkout trước khi định nghĩa contract.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
