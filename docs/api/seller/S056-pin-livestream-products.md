# S-056 Gắn sản phẩm livestream

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-056](../../specs/functions.md#L332)                                                                            |
| Tham chiếu nghiệp vụ       | U16; 1.138                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PUT /api/v1/seller/stores/{storeId}/livestreams/{streamId}/products`                                             |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Danh sách sản phẩm đang bán và thứ tự ghim.

### Response thành công

- Danh sách sản phẩm ghim.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Sản phẩm đã ngừng bán hoặc ngoài gian hàng.

### Quy tắc nghiệp vụ

- Chọn sản phẩm đang bán và ghim cho người xem.
- Chốt cập nhật thời gian thực và phạm vi hiển thị cho người xem.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
