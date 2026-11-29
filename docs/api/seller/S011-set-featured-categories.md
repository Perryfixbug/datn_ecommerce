# S-011 Cập nhật danh mục hiển thị

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-011](../../specs/functions.md#L252)                                                                            |
| Tham chiếu nghiệp vụ       | U14; 1.82                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PATCH /api/v1/seller/stores/{storeId}/appearance/categories`                                                     |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

PATCH nhận `categoryIds` theo thứ tự hiển thị, tối đa 100 ID riêng của cửa hàng, loại trừ danh mục toàn sàn. HTTP 400 đối với ID trùng, không tồn tại hoặc thuộc cửa hàng khác. Gửi mảng rỗng để xóa lựa chọn hiển thị.

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-stores.spec.ts).
