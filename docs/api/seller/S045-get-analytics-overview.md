# S-045 Xem tổng quan kinh doanh

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-045](../../specs/functions.md#L316)                                                                            |
| Tham chiếu nghiệp vụ       | U15; 1.114                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/analytics/overview`                                                                           |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Khoảng thời gian báo cáo.

### Response thành công

- Tổng quan gian hàng, số liệu bằng 0 khi kỳ không có dữ liệu.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Khoảng thời gian không hợp lệ.

### Quy tắc nghiệp vụ

- Xem báo cáo gian hàng, hiển thị 0 khi chưa có dữ liệu.
- Chốt công thức và nguồn số liệu tài chính/vận hành.

### Đối chiếu thiết kế

- Chỉ số tổng quan là theo cửa hàng được chọn. Công thức và kỳ so sánh xem R-11. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=136-8006)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
