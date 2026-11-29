# C-058 Xem lịch sử, kết quả yêu cầu

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-058](../../specs/functions.md#L212)                                                                                     |
| Tham chiếu nghiệp vụ       | U22; 1.126                                                                                                                 |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/support/requests`<br>`GET /api/v1/support/requests/{requestId}`                                               |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Cursor cho danh sách; requestId khi xem chi tiết.

### Response thành công

- Danh sách hồ sơ, trạng thái, nội dung và kết quả.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Hồ sơ ngoài phạm vi hoặc cursor sai.

### Quy tắc nghiệp vụ

- Xem danh sách, trạng thái, nội dung chi tiết và kết quả xử lý.
- Chốt cách quy chiếu báo cáo và khiếu nại, cùng phạm vi ghi chú có thể hiển thị.

### Đối chiếu thiết kế

- Đề xuất định danh `complaint:id`, `report:id` hoặc `dispute:orderId:storeId` như Admin. Dữ liệu lịch sử công khai cần chốt R-05. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=394-16314)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
