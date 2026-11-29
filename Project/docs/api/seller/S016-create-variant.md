# S-016 Thêm biến thể

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-016](../../specs/functions.md#L262)                                                                            |
| Tham chiếu nghiệp vụ       | U11; 1.69                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/products/{productId}/variants`                                              |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

POST nhận tên, thuộc tính phân loại, giá VND nguyên dạng chuỗi, số lượng tồn nguyên và ảnh tùy chọn. HTTP 201 trả biến thể và `version`. Tổ hợp phân loại đang hoạt động phải duy nhất, bỏ qua khác biệt chữ hoa/thường.

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-products.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-products.spec.ts).
