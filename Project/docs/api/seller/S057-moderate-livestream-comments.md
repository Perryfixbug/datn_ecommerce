# S-057 Quản lý bình luận livestream

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-057](../../specs/functions.md#L333)                                                                                                                           |
| Tham chiếu nghiệp vụ       | U16; 1.139                                                                                                                                                       |
| Actor                      | Người bán                                                                                                                                                        |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/livestreams/{streamId}/comments`<br>`POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/comments/{commentId}/hide` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan.                                                |

### Request

- streamId, cursor đề xuất và commentId khi ẩn.

### Response thành công

- Danh sách bình luận hoặc kết quả ẩn.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Bình luận ngoài phiên hoặc không còn khả dụng.

### Quy tắc nghiệp vụ

- Xem bình luận thời gian thực, ẩn bình luận vi phạm.
- Chốt kênh realtime, quyền điều phối và cách hiển thị bình luận đã ẩn.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
