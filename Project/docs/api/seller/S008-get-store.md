# S-008 Xem thông tin cửa hàng

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-008](../../specs/functions.md#L249)                                                                            |
| Tham chiếu nghiệp vụ       | U14                                                                                                               |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/stores`<br>`GET /api/v1/seller/stores/{storeId}`                                              |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

Danh sách trả `items` và `total` của người bán đang đăng nhập. Chi tiết trả HTTP 200, gồm trạng thái kinh doanh và trạng thái xét duyệt riêng của cửa hàng. HTTP 404 khi mã không tồn tại hoặc cửa hàng thuộc người bán khác.

### Đối chiếu thiết kế

- Màn danh sách hỗ trợ chọn gian hàng làm ngữ cảnh cho sản phẩm và đơn hàng. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=145-8530)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-stores.spec.ts).
