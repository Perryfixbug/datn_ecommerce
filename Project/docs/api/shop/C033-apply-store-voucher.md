# C-033 Áp dụng voucher cửa hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-033](../../specs/functions.md#L167)                                                                                     |
| Tham chiếu nghiệp vụ       | U5; 1.49                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/checkout/{checkoutId}/vouchers`                                                                              |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Mã hoặc ID voucher và ngữ cảnh checkout.

### Response thành công

- Kết quả áp dụng và bảng chi phí mới.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Voucher hết hạn, sai gian hàng hoặc không đủ điều kiện.

### Quy tắc nghiệp vụ

- Chọn/nhập mã, kiểm tra điều kiện và tính lại tổng tiền.
- Quy tắc cộng dồn, phân bổ ưu đãi và giữ lượt sử dụng TBD.

### Đối chiếu thiết kế

- Voucher và ghi chú áp theo từng gian hàng. Chốt nơi ghi nhận ghi chú, giữ lượt voucher và phân bổ khi huỷ một đơn shop. Xem R-03. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=108-6050)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.

### Giá sỉ và voucher

Giá sỉ áp theo số lượng của cùng một biến thể. Nếu khớp một bậc, dùng đơn giá của bậc đó; nếu không khớp, dùng giá lẻ. Voucher đủ điều kiện được tính sau, trên số tiền hàng đã áp giá sỉ. Checkout vẫn áp dụng điều kiện, mức giảm tối đa và phạm vi của từng voucher. [Hợp đồng giá sỉ theo biến thể](../seller/S018-set-wholesale-pricing.md).
