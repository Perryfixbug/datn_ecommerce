# S-019 Xóa biến thể

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-019](../../specs/functions.md#L265)                                                                            |
| Tham chiếu nghiệp vụ       | U11; 1.72; YC toàn vẹn                                                                                            |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `DELETE /api/v1/seller/stores/{storeId}/products/{productId}/variants/{variantId}`                                |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

DELETE xóa mềm biến thể và trả HTTP 204. Giữ thông tin giao dịch cũ, chặn nếu biến thể là lựa chọn cuối cùng hoặc còn đơn chưa hoàn tất.

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-products.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-products.spec.ts).
