# S-022 Sửa danh mục

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-022](../../specs/functions.md#L273)                                                                            |
| Tham chiếu nghiệp vụ       | U13; 1.112                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PATCH /api/v1/seller/stores/{storeId}/catalog/categories/{categoryId}`                                           |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

PATCH đổi tên, cha hoặc danh sách sản phẩm. parentId null chuyển lên cấp gốc. productIds thay toàn bộ liên kết khi được gửi. API chặn tự làm cha, vượt hai cấp và tham chiếu ngoài gian hàng.

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-catalog.tsp).
