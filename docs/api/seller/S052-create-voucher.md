# S-052 Tạo voucher

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-052](../../specs/functions.md#L328)                                                                            |
| Tham chiếu nghiệp vụ       | U16; 1.135                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/vouchers`                                                                   |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Mã, ưu đãi, kỳ hiệu lực và điều kiện.

### Response thành công

- Voucher vừa tạo.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Mã trùng hoặc điều kiện không hợp lệ.

### Quy tắc nghiệp vụ

- Thiết lập mã giảm giá và điều kiện áp dụng của cửa hàng.
- Chốt loại ưu đãi, quy tắc cộng dồn và quan hệ với checkout nhiều gian hàng.

### Đối chiếu thiết kế

- Figma có mức giảm tiền/phần trăm, trần giảm, giá trị đơn tối thiểu, thời gian, tổng lượt và lượt theo người. Đồng bộ hiệu lực với C-033. A-035 khuyến mãi toàn sàn đang tạm bỏ qua. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-15619)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
