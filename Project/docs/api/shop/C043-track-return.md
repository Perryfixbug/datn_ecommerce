# C-043 Theo dõi kết quả hoàn hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-043](../../specs/functions.md#L182)                                                                                     |
| Tham chiếu nghiệp vụ       | U9; 1.57; 1.61                                                                                                             |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/orders/{orderId}/stores/{storeId}/return`                                                                     |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- orderId và storeId.

### Response thành công

- Trạng thái, kết quả và thông tin chuyển tranh chấp nếu có.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Hồ sơ không thuộc đơn hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Trả trạng thái phiếu, phán quyết và trạng thái hoàn tiền riêng. Khi người mua thắng, COD đã thu hoàn vào Ví Anhà và VNPay hoàn về giao dịch gốc. Hoàn đối với đơn đã trả bằng Ví Anhà còn chờ chốt. Người bán thắng thì giải ngân đơn shop đúng một lần.

### Đối chiếu thiết kế

- Chiếu công khai trạng thái phiếu, phản hồi shop, phán quyết và dòng thời gian theo quyền. A-033 chỉ phân xử. Giữ trạng thái chuyển tiền riêng. Xem R-04–R-05. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=394-16314)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
