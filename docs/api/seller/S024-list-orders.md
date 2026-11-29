# S-024 Xem danh sách đơn

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-024](../../specs/functions.md#L280)                                                                            |
| Tham chiếu nghiệp vụ       | U9; 1.58–1.61                                                                                                     |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/orders`                                                                      |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- `storeId` từ path, cursor và bộ lọc trạng thái. Chốt phạm vi bộ lọc Figma trong TypeSpec.

### Response thành công

- Danh sách đơn shop với `items` và `nextCursor`. Frontend đang dùng mã đơn, tên người mua, tổng tiền và trạng thái. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Bộ lọc hoặc cursor không hợp lệ.

### Quy tắc nghiệp vụ

- Kiểm tra sở hữu shop và giới hạn dữ liệu theo `storeId`. Phạm vi tìm kiếm và xuất Excel theo tài liệu chức năng cần chốt trước khi triển khai.

### Đối chiếu thiết kế

- Lọc theo trạng thái đơn shop, thời gian và phương thức thanh toán. Tìm theo mã đơn, người mua, sản phẩm và xuất danh sách Excel cần chốt phạm vi. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-10129)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
