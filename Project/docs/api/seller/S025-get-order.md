# S-025 Xem chi tiết đơn

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-025](../../specs/functions.md#L281)                                                                            |
| Tham chiếu nghiệp vụ       | U9; 1.60                                                                                                          |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/orders/{orderId}`                                                            |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- `orderId` và `storeId`.

### Response thành công

- Dòng hàng, thông tin giao nhận cần thiết và trạng thái.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Đơn ngoài gian hàng.

### Quy tắc nghiệp vụ

- Xem sản phẩm, giao nhận và trạng thái để xử lý.
- Chỉ trả các dòng và dữ liệu giao nhận thuộc phạm vi xử lý của gian hàng.

### Đối chiếu thiết kế

- Chi tiết theo cặp orderId/storeId, trả đúng dòng của gian hàng sở hữu và dữ liệu người nhận cần thiết. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-10820)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
