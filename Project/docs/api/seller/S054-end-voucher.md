# S-054 Kết thúc voucher

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-054](../../specs/functions.md#L330)                                                                            |
| Tham chiếu nghiệp vụ       | U16; 1.136                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/vouchers/{voucherId}/end`                                                   |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- voucherId.

### Response thành công

- Voucher hết hiệu lực cho lượt áp dụng mới.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Voucher ngoài phạm vi hoặc xung đột.

### Quy tắc nghiệp vụ

- Dừng hiệu lực để không áp dụng cho giao dịch mới.
- Chốt quyền lợi của checkout đang giữ ưu đãi và thời điểm dừng hiệu lực.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
