# S-050 Xem top sản phẩm

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-050](../../specs/functions.md#L321)                                                                            |
| Tham chiếu nghiệp vụ       | U15; 1.116                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/analytics/top-products`                                                                       |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Khoảng thời gian báo cáo.

### Response thành công

- Tối đa 5 sản phẩm có doanh số cao nhất.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Khoảng thời gian không hợp lệ.

### Quy tắc nghiệp vụ

- Hiển thị 5 sản phẩm doanh số cao nhất trong kỳ.
- Chốt doanh số theo số lượng hay giá trị, xử lý hoàn và đồng hạng.

### Đối chiếu thiết kế

- Top 5 theo kỳ của từng shop, khác A-041 top 10 toàn sàn. Chốt doanh số, doanh thu và tỷ trọng. Xem R-11. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-17380)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
