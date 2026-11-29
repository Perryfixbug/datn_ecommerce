# S-017 Cập nhật giá và tồn kho

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-017](../../specs/functions.md#L263)                                                                            |
| Tham chiếu nghiệp vụ       | U11; 1.70                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PATCH /api/v1/seller/stores/{storeId}/products/{productId}/variants/{variantId}`                                 |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

PATCH nhận `version` hiện tại và ít nhất một trường `price` hoặc `stock`. Giá là VND nguyên dạng chuỗi, tồn kho là số nguyên không âm. HTTP 409 khi phiên bản đã thay đổi.

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-products.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-products.spec.ts).
