# S-012 Xem danh sách sản phẩm

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-012](../../specs/functions.md#L258)                                                                            |
| Tham chiếu nghiệp vụ       | U11; 1.65                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/products`<br>`GET /api/v1/seller/stores/{storeId}/products/{productId}`      |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

GET trả danh sách theo cửa hàng sở hữu, giảm dần theo ID. Bộ lọc gồm `search` theo tên/mã, `categoryId`, `status` và `inStock`. Dùng `cursor` và `limit` từ 1 đến 100. Giá là giá thấp nhất trong các biến thể đang bán, tồn là tổng tồn các biến thể này. Sản phẩm xóa mềm được loại khỏi danh sách. GET chi tiết trả các biến thể đang bán, phiên bản hiện tại và các bậc giá sỉ.

### Đối chiếu thiết kế

- Màn hình dùng tìm tên/SKU, lọc danh mục, hết hàng/hiện/ẩn/khóa, tổng tồn và số đã bán. Scope Excel và SKU xem R-08. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-11919)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-products.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-products.spec.ts).
