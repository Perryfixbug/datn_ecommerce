# S-046 Xem tài chính

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-046](../../specs/functions.md#L317)                                                                            |
| Tham chiếu nghiệp vụ       | U15; 1.114                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/analytics/finance`                                                                            |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Khoảng thời gian báo cáo.

### Response thành công

- Doanh thu thực nhận, tiền tạm giữ và phí sàn.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Khoảng thời gian không hợp lệ.

### Quy tắc nghiệp vụ

- Theo dõi doanh thu thực nhận, tiền tạm giữ, phí sàn.
- Chốt mốc ghi nhận, hoàn tiền và cách biểu diễn các khoản phí.

### Đối chiếu thiết kế

- Cần doanh thu gộp/thực nhận, tiền tạm giữ và phí sàn theo kỳ. A-038 toàn sàn dùng mô hình thanh toán/hoàn tiền khác phạm vi. Xem R-11. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-17380)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
