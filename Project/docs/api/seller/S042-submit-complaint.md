# S-042 Gửi khiếu nại

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-042](../../specs/functions.md#L308)                                                                            |
| Tham chiếu nghiệp vụ       | U22; 1.124                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/complaints`                                                                                  |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Đơn liên quan, nội dung và bằng chứng.

### Response thành công

- Hồ sơ khiếu nại đã tiếp nhận.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Đơn ngoài phạm vi hoặc thiếu nội dung.

### Quy tắc nghiệp vụ

- Chọn đơn liên quan, nhập nội dung và bằng chứng gửi sàn.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
