# S-021 Thêm danh mục

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-021](../../specs/functions.md#L272) |
| Tham chiếu nghiệp vụ | U13; 1.111 |
| Actor | Người bán |
| Method/path | `POST /api/v1/seller/stores/{storeId}/catalog/categories` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Tên, `parentId` nếu có và các sản phẩm thuộc gian hàng được chọn.

### Response thành công

- Danh mục vừa tạo.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Tên trống/trùng hoặc có sản phẩm ngoài gian hàng.

### Quy tắc nghiệp vụ

- Danh mục shop tối đa hai cấp. Từ chối danh mục cha ngoài shop, tên trống và trùng tên theo quy tắc cần chốt. Breadcrumb của sản phẩm đi từ danh mục sàn sang tối đa hai cấp danh mục shop.

### Đối chiếu thiết kế

- Cây danh mục có danh mục cấp 1 và cấp 2. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-13327)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
