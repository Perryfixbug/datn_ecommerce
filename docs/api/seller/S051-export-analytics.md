# S-051 Xuất báo cáo Excel

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-051](../../specs/functions.md#L322)                                                                            |
| Tham chiếu nghiệp vụ       | U15; 1.117                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/analytics/export`                                                                            |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Loại báo cáo và cùng bộ lọc với màn hình.

### Response thành công

- Tệp Excel hoặc tham chiếu tác vụ xuất.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Bộ lọc sai hoặc dữ liệu vượt giới hạn.

### Quy tắc nghiệp vụ

- Xuất số liệu theo bộ lọc hiện tại ra tệp Excel.
- Chốt xuất đồng bộ hay bất đồng bộ, giới hạn và quyền tải lại.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
