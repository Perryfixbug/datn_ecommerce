# S-030 Chấp nhận hoàn hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-030](../../specs/functions.md#L286)                                                                            |
| Tham chiếu nghiệp vụ       | U9; 1.61                                                                                                          |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/acceptance`                                         |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- orderId và storeId.

### Response thành công

- Kết quả chấp nhận và trạng thái hoàn tiền.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Yêu cầu đã xử lý hoặc sai trạng thái.

### Quy tắc nghiệp vụ

- Ghi nhận chấp nhận hoàn và theo dõi riêng trạng thái hoàn tiền. Khi đủ điều kiện, hoàn toàn bộ phần đã thu của đơn shop. SLA và điều kiện nhận hàng trả còn cần chốt.

### Đối chiếu thiết kế

- Ghi nhận chấp nhận và trạng thái hoàn tiền riêng. SLA, tự chấp nhận và xử lý tiền xem R-04. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-11403)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
