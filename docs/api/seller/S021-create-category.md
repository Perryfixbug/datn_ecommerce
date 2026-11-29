# S-021 Thêm danh mục

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-021](../../specs/functions.md#L272)                                                                            |
| Tham chiếu nghiệp vụ       | U13; 1.111                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/catalog/categories`                                                         |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

POST nhận tên, parentId tùy chọn và productIds tùy chọn. HTTP 201 khi tạo. Tối đa hai cấp. Tên duy nhất giữa các mục cùng cha và không phân biệt hoa thường. Sản phẩm phải thuộc cùng cửa hàng.

### Đối chiếu thiết kế

- Cây danh mục có danh mục cấp 1 và cấp 2. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-13327)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-catalog.tsp).
