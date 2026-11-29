# S-009 Cập nhật thông tin cửa hàng

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-009](../../specs/functions.md#L250)                                                                            |
| Tham chiếu nghiệp vụ       | U14; 1.80                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PATCH /api/v1/seller/stores/{storeId}`                                                                           |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

PATCH chỉ nhận `name`, `description` và `imageUrl`. Giá trị `null` xóa mô tả hoặc ảnh đại diện. Ảnh nhận tham chiếu HTTPS hoặc đường dẫn nội bộ. HTTP 409 với cửa hàng bị khóa. Cập nhật thông tin công khai giữ nguyên trạng thái kinh doanh và kết quả xét duyệt.

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-stores.spec.ts).
