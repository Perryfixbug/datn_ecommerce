# S-047 Xem vận hành

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-047](../../specs/functions.md#L318)                                                                            |
| Tham chiếu nghiệp vụ       | U15; 1.114                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/analytics/operations`                                                                         |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Khoảng thời gian báo cáo.

### Response thành công

- Tổng đơn, đơn giao/hủy và tỷ lệ hoàn.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Khoảng thời gian không hợp lệ.

### Quy tắc nghiệp vụ

- Theo dõi tổng đơn, đơn giao/hủy, tỷ lệ hoàn.
- Chốt tập đơn và mẫu số cho từng chỉ số.

### Đối chiếu thiết kế

- Tỷ lệ hoàn và tỷ lệ hủy là hai chỉ số riêng, tính trên tập đơn shop cần chốt. A-039 dùng tỷ lệ hủy trên DonHang. Xem R-11. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-17380)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
