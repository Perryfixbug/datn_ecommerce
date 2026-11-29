# S-049 Lọc báo cáo theo thời gian

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-049](../../specs/functions.md#L320)                                                                                                                                  |
| Tham chiếu nghiệp vụ       | U15; 1.115                                                                                                                                                              |
| Actor                      | Người bán                                                                                                                                                               |
| Method/path                | `GET /api/v1/seller/analytics/overview`<br>`GET /api/v1/seller/analytics/finance`<br>`GET /api/v1/seller/analytics/operations`<br>`GET /api/v1/seller/analytics/growth` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan.                                                       |

### Request

- Mốc thời gian có sẵn hoặc khoảng bắt đầu/kết thúc.

### Response thành công

- Báo cáo giới hạn trong kỳ đã chọn.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Khoảng đảo ngược hoặc vượt giới hạn.

### Quy tắc nghiệp vụ

- Chọn mốc/khoảng tùy chọn, chặn khoảng không hợp lệ.
- Chốt múi giờ nghiệp vụ và biên thời gian dùng chung.

### Đối chiếu thiết kế

- Có preset hôm nay, 7 ngày, 30 ngày, tùy chọn và kỳ đối chiếu. Chốt múi giờ, biên thời gian, và tiêu chí chọn kỳ so sánh. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-17380)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
