# S-029 Xem yêu cầu hoàn hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-029](../../specs/functions.md#L285)                                                                            |
| Tham chiếu nghiệp vụ       | U9; 1.61                                                                                                          |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/returns`<br>`GET /api/v1/seller/stores/{storeId}/orders/{orderId}/return`    |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- `storeId` và bộ lọc/cursor cho danh sách. Thêm `orderId` khi xem chi tiết.

### Response thành công

- Lý do, mô tả, trạng thái và bằng chứng được phép xem.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Yêu cầu không thuộc đơn/gian hàng.

### Quy tắc nghiệp vụ

- Xem lý do, mô tả và bằng chứng ảnh/video.
- Quyền truy cập bằng chứng và thời hạn đường dẫn cần chốt.

### Đối chiếu thiết kế

- Figma có tab theo trạng thái, hạn phản hồi và chi tiết tiền/bằng chứng. Route danh sách theo cửa hàng và chi tiết theo cặp đơn/shop. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-11403)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
