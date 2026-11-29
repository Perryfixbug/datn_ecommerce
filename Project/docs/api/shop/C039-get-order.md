# C-039 Xem chi tiết đơn hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-039](../../specs/functions.md#L178)                                                                                     |
| Tham chiếu nghiệp vụ       | U9; 1.54                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/orders/{orderId}/stores/{storeId}`                                                                            |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- `orderId` và `storeId`.

### Response thành công

- Chi tiết đơn shop gồm snapshot địa chỉ giao, các khoản thanh toán, nhật ký và `availableActions` dự kiến. Frontend nhận `cancel` hoặc `confirmReceipt` từ API để quyết định nút hiển thị. Hợp đồng bổ sung quyền yêu cầu hoàn sau khi chốt quy trình. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Đơn không tồn tại hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Xem mã, thời điểm đặt, trạng thái, địa chỉ, thanh toán, sản phẩm và chi phí.

### Đối chiếu thiết kế

- Đề xuất chi tiết đơn shop có cả hai mã hiển thị, snapshot vận chuyển và timeline công khai. Buyer phải sở hữu đơn chính. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=155-7721)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
