# C-041 Xác nhận đã nhận hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-041](../../specs/functions.md#L180)                                                                                     |
| Tham chiếu nghiệp vụ       | U9; 1.56                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/orders/{orderId}/stores/{storeId}/receipt`                                                                   |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- `orderId` và `storeId`.

### Response thành công

- Đơn hoàn tất và kết quả xử lý liên quan.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Đơn chưa giao hoặc đã xử lý.

### Quy tắc nghiệp vụ

- Chỉ xác nhận đơn shop đã giao đủ điều kiện. Khi đã nhận và không có tranh chấp đang mở, chuyển tiền tạm giữ sang khả dụng cho shop đúng một lần. Tách kết quả ghi nhận đã nhận và trạng thái tài chính.

### Đối chiếu thiết kế

- Thao tác nhắm vào đơn shop. Tách thời điểm xác nhận nhận khỏi trạng thái chuyển tiền. Xem R-04. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=173-9725)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
