# C-045 Đánh giá cửa hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-045](../../specs/functions.md#L189)                                                                                     |
| Tham chiếu nghiệp vụ       | U6; 1.102                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/stores/{storeId}/reviews`                                                                                    |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Số sao, nhận xét và tham chiếu ảnh nếu có.

### Response thành công

- Đánh giá gian hàng được tiếp nhận.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Chưa từng đặt đơn tại gian hàng hoặc thiếu sao.

### Quy tắc nghiệp vụ

- Gửi sao/nhận xét/ảnh; bắt buộc đã có đơn với cửa hàng và đã chọn sao.
- Chốt giới hạn mỗi đơn hay mỗi gian hàng và vòng đời đánh giá.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
