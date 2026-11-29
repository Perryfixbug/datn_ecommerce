# S-053 Cập nhật voucher

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-053](../../specs/functions.md#L329)                                                                            |
| Tham chiếu nghiệp vụ       | U16; 1.136                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PATCH /api/v1/seller/stores/{storeId}/vouchers/{voucherId}`                                                      |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Cấu hình cần thay đổi.

### Response thành công

- Voucher sau cập nhật.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Voucher ngoài phạm vi hoặc trường bị khóa.

### Quy tắc nghiệp vụ

- Sửa cấu hình theo điều kiện cho phép; giới hạn sửa khi đã sử dụng cần làm rõ.
- Chốt phần nào được sửa sau khi phát hành hoặc đã dùng.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
