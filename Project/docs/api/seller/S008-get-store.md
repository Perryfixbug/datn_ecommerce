# S-008 Xem thông tin cửa hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-008](../../specs/functions.md#L249) |
| Tham chiếu nghiệp vụ | U14 |
| Actor | Người bán |
| Method/path | `GET /api/v1/seller/stores`<br>`GET /api/v1/seller/stores/{storeId}` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Danh sách lấy theo phiên. Chi tiết nhận `storeId` ở path.

### Response thành công

- Danh sách gian hàng sở hữu hoặc chi tiết một gian hàng, có trạng thái kinh doanh và trạng thái duyệt riêng. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Chưa có gian hàng hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Người bán có thể sở hữu nhiều gian hàng. Backend kiểm tra quyền ở mỗi request. Seller tự mở lại gian hàng do mình tạm đóng, Admin gỡ khóa do Admin đặt.

### Đối chiếu thiết kế

- Màn danh sách hỗ trợ chọn gian hàng làm ngữ cảnh cho sản phẩm và đơn hàng. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=145-8530)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
