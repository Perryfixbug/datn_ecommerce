# C-038 Xem lịch sử đơn hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-038](../../specs/functions.md#L177)                                                                                     |
| Tham chiếu nghiệp vụ       | U9; 1.53                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/orders`                                                                                                       |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Query trạng thái, khoảng thời gian và cursor; kịch bản 10 đơn/lần.

### Response thành công

- Trang `items` và `nextCursor`. Mỗi mục ứng với một đơn shop, có `orderId`, `storeId`, mã đơn chính/mã đơn shop, trạng thái, thời điểm đặt, sản phẩm, tổng tiền và sự kiện mới nhất. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Bộ lọc hoặc cursor không hợp lệ.

### Quy tắc nghiệp vụ

- Xem đơn mới nhất trước, tải 10 đơn/lần theo kịch bản; lọc trạng thái và khoảng thời gian.

### Đối chiếu thiết kế

- Mỗi mục lịch sử hiển thị đơn shop, mã đơn chính, mã shop order, trạng thái giao/hoàn và mốc cập nhật cuối. Trạng thái thanh toán thuộc cấp đơn chính. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=152-7584)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
