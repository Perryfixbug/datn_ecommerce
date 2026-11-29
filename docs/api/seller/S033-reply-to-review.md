# S-033 Phản hồi đánh giá

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-033](../../specs/functions.md#L294)                                                                            |
| Tham chiếu nghiệp vụ       | U6; 1.104                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/reviews/{reviewId}/reply`                                                                    |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Nội dung phản hồi.

### Response thành công

- Phản hồi hiển thị dưới đánh giá.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Nội dung trống hoặc đánh giá ngoài phạm vi.

### Quy tắc nghiệp vụ

- Gửi phản hồi không trống, hiển thị dưới đánh giá và báo người mua.
- Chốt số lượt phản hồi và khả năng cập nhật; thông báo cho người mua.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
