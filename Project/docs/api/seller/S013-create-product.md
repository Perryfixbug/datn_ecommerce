# S-013 Thêm sản phẩm

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-013](../../specs/functions.md#L259)                                                                            |
| Tham chiếu nghiệp vụ       | U11; 1.66                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/products`                                                                   |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

POST nhận tên, mô tả, một danh mục sàn, ảnh và ít nhất một biến thể. Có thể gửi danh mục shop, thông số và thẻ. Cửa hàng phải hoạt động và được duyệt. HTTP 201 trả sản phẩm đã tự đăng bán với `Hien` và `DaDuyet`. Kiểm tra trùng tổ hợp biến thể và quyền sở hữu danh mục shop.

### Đối chiếu thiết kế

- Đề xuất tham chiếu đúng một danh mục sàn do A-017 quản trị, nhiều danh mục shop thuộc cùng gian hàng, ảnh sản phẩm, thông số và danh sách biến thể. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-12617)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-products.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-products.spec.ts).
