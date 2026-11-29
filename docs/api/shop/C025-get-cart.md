# C-025 Xem giỏ hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-025](../../specs/functions.md#L154)                                                                                     |
| Tham chiếu nghiệp vụ       | U3; 1.32                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/cart`                                                                                                         |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Lấy giỏ theo phiên hiện tại.

### Response thành công

- Danh sách dòng giỏ và tổng tiền; hỗ trợ giỏ trống.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Phiên không hợp lệ.

### Quy tắc nghiệp vụ

- Xem sản phẩm thuộc giỏ tài khoản; có trạng thái giỏ trống.

### Đối chiếu thiết kế

- Đề xuất trả dòng giỏ theo nhóm gian hàng, lựa chọn hiện tại, phí dự kiến theo nhóm và tổng trên các dòng được chọn. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=89-5376)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
