# S-020 Xem danh mục

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-020](../../specs/functions.md#L271)                                                                            |
| Tham chiếu nghiệp vụ       | U13; 1.110                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/catalog/categories`                                                          |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

GET trả danh sách theo cửa hàng, gồm ID, tên, ID cha và số sản phẩm chưa xóa liên kết trực tiếp. Danh mục cấp gốc có parentId null. Danh sách trống trả items rỗng.

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-catalog.tsp).
