# S-041 Báo cáo vi phạm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-041](../../specs/functions.md#L307)                                                                            |
| Tham chiếu nghiệp vụ       | U22; 1.123                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/reports`                                                                                     |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Loại đối tượng, ID, loại vi phạm, mô tả và bằng chứng.

### Response thành công

- Báo cáo đã tiếp nhận.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Đối tượng sai hoặc báo cáo trùng đang chờ.

### Quy tắc nghiệp vụ

- Báo cáo sản phẩm/cửa hàng/người dùng, gửi bằng chứng; chặn báo cáo trùng đang chờ xử lý.
- Chốt giới hạn bằng chứng và trạng thái có thể hiển thị.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
