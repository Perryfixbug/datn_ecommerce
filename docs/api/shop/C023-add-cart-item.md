# C-023 Thêm vào giỏ

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-023](../../specs/functions.md#L152)                                                                                     |
| Tham chiếu nghiệp vụ       | U2; 1.30                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/cart/items`                                                                                                  |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Sản phẩm, biến thể và số lượng.

### Response thành công

- Dòng giỏ sau thêm.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Biến thể không hợp lệ hoặc thiếu tồn kho.

### Quy tắc nghiệp vụ

- Thêm sản phẩm/biến thể với số lượng đã chọn; yêu cầu đăng nhập và đủ tồn kho.
- Quy tắc gộp dòng và xử lý retry TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
