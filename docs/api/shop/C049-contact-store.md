# C-049 Liên hệ từ trang cửa hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-049](../../specs/functions.md#L198)                                                                                     |
| Tham chiếu nghiệp vụ       | U8; 1.107                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/conversations`                                                                                               |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- storeId.

### Response thành công

- Cuộc trò chuyện mới hoặc đang tồn tại.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Gian hàng không khả dụng.

### Quy tắc nghiệp vụ

- Mở/tiếp tục trò chuyện với người bán từ trang cửa hàng.
- Chốt khóa nhận diện để không tạo trùng khi gọi lại.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
