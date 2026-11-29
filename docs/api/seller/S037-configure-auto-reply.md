# S-037 Cấu hình trả lời tự động

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-037](../../specs/functions.md#L298)                                                                            |
| Tham chiếu nghiệp vụ       | U8; 1.109                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PUT /api/v1/seller/store/auto-reply`                                                                             |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Nội dung và trạng thái bật/tắt đề xuất.

### Response thành công

- Cấu hình tự động trả lời.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Nội dung hoặc cấu hình không hợp lệ.

### Quy tắc nghiệp vụ

- Thiết lập nội dung phản hồi tự động của cửa hàng.
- Chốt điều kiện kích hoạt và ngăn gửi lặp trong cùng hội thoại.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
