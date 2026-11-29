# C-055 Báo cáo vi phạm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-055](../../specs/functions.md#L209)                                                                                     |
| Tham chiếu nghiệp vụ       | U22; 1.123                                                                                                                 |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/reports`                                                                                                     |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Loại đối tượng, ID đối tượng, loại vi phạm, mô tả và bằng chứng.

### Response thành công

- Báo cáo đã tiếp nhận.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Báo cáo trùng đang chờ hoặc đối tượng không hợp lệ.

### Quy tắc nghiệp vụ

- Báo cáo sản phẩm/cửa hàng/người dùng kèm loại, mô tả, bằng chứng; chặn báo cáo trùng đang chờ xử lý.
- Chốt giới hạn bằng chứng; API kết luận của Admin dùng quyền riêng.

### Đối chiếu thiết kế

- Báo cáo sản phẩm có loại/lý do, mô tả và bằng chứng tùy luồng. A-032 kết luận báo cáo sản phẩm và chưa có quyết định xử lý các loại còn lại. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=298-15071)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
