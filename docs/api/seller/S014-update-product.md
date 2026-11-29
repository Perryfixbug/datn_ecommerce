# S-014 Cập nhật sản phẩm

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-014](../../specs/functions.md#L260)                                                                            |
| Tham chiếu nghiệp vụ       | U11; 1.67                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PATCH /api/v1/seller/stores/{storeId}/products/{productId}`                                                      |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

PATCH cập nhật các trường sản phẩm và có thể đặt `visibility` thành `Hien` hoặc `An`. Khóa của Admin được giữ khi sửa thông tin. Yêu cầu thay đổi hiển thị của sản phẩm đang khóa trả HTTP 409. Cập nhật danh mục shop thay toàn bộ liên kết khi gửi `shopCategoryIds`.

### Đối chiếu thiết kế

- Tách ý định hiển thị của người bán, tồn kho và khóa của Admin. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=451-16414)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-products.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-products.spec.ts).
