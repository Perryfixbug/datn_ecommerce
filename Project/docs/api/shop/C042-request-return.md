# C-042 Gửi yêu cầu hoàn hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-042](../../specs/functions.md#L181)                                                                                     |
| Tham chiếu nghiệp vụ       | U9; 1.57                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/orders/{orderId}/stores/{storeId}/return`                                                                    |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Lý do, mô tả và tham chiếu bằng chứng.

### Response thành công

- Hồ sơ hoàn hàng vừa tạo.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Quá 15 ngày, đã xác nhận nhận hàng hoặc bằng chứng sai.

### Quy tắc nghiệp vụ

- Tạo phiếu theo cặp `orderId`/`storeId`, lưu lý do và bằng chứng. Điều kiện, mốc tính thời hạn và SLA còn cần xác nhận. Khi người mua thắng, hoàn toàn bộ khoản đã thu của đơn shop theo R-04.

### Đối chiếu thiết kế

- Đề xuất một phiếu HoanHang cho cặp orderId/storeId theo schema. Chốt SLA phản hồi, bằng chứng và nguồn tiền. Xem R-04. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=173-10529)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
