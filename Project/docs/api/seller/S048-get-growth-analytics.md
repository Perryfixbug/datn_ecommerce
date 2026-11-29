# S-048 Xem tăng trưởng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-048](../../specs/functions.md#L319)                                                                            |
| Tham chiếu nghiệp vụ       | U15; 1.114                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/analytics/growth`                                                                             |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Khoảng thời gian báo cáo.

### Response thành công

- Chuỗi doanh thu và số đơn theo ngày.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Khoảng thời gian không hợp lệ.

### Quy tắc nghiệp vụ

- Theo dõi doanh thu và số đơn theo ngày.
- Chốt timestamp ghi nhận và cách biểu diễn ngày trống.

### Đối chiếu thiết kế

- Chuỗi doanh thu và số đơn theo ngày, khác A-040 vốn thống kê người dùng/cửa hàng. Xem R-11. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-17380)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
