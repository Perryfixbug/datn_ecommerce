# C-050 Liên hệ từ trang sản phẩm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-050](../../specs/functions.md#L199)                                                                                     |
| Tham chiếu nghiệp vụ       | U2; U8; 1.108                                                                                                              |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/conversations`                                                                                               |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- productId và ngữ cảnh sản phẩm đề xuất.

### Response thành công

- Cuộc trò chuyện với người bán và ngữ cảnh sản phẩm.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Sản phẩm không khả dụng.

### Quy tắc nghiệp vụ

- Mở trò chuyện kèm ngữ cảnh sản phẩm đang xem.
- Dùng chung C-049; backend đối chiếu gian hàng từ sản phẩm.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
