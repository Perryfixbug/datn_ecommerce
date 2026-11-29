# S-015 Xóa sản phẩm

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-015](../../specs/functions.md#L261)                                                                            |
| Tham chiếu nghiệp vụ       | U11; 1.68                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `DELETE /api/v1/seller/stores/{storeId}/products/{productId}`                                                     |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

DELETE xóa mềm và trả HTTP 204. Giữ bản ghi giao dịch cũ. Trả HTTP 409 nếu sản phẩm còn đơn chưa hoàn tất. Sản phẩm đã xóa bị loại khỏi danh sách và các thao tác cập nhật của Seller.

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-products.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-products.spec.ts).
