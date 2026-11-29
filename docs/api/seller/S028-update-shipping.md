# S-028 Cập nhật giao hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-028](../../specs/functions.md#L284)                                                                            |
| Tham chiếu nghiệp vụ       | U9; 1.60                                                                                                          |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/shipment-status`                                           |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Trạng thái đích và thời điểm giao theo luồng được duyệt.

### Response thành công

- Trạng thái giao hàng đã cập nhật.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Chuyển trạng thái sai hoặc sự kiện xung đột.

### Quy tắc nghiệp vụ

- Chuyển chờ lấy hàng → đang giao → đã giao; ghi thời điểm giao, gửi thông báo.
- Chốt nguồn cập nhật, quyền người bán và dữ liệu từ vận chuyển.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
