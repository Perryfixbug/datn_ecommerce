# S-023 Xóa danh mục

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-023](../../specs/functions.md#L274)                                                                            |
| Tham chiếu nghiệp vụ       | U13; 1.113                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `DELETE /api/v1/seller/stores/{storeId}/catalog/categories/{categoryId}`                                          |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

DELETE trả HTTP 204. Trong cùng transaction, xóa danh mục và các mục con, gỡ liên kết sản phẩm và bỏ các mục đã xóa khỏi danh sách hiển thị. Dữ liệu sản phẩm và đơn hàng được giữ.

### Đối chiếu thiết kế

- Thao tác xóa nhánh giữ các sản phẩm trong gian hàng. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-13327)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-catalog.tsp).
