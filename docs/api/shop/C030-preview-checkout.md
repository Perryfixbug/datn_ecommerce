# C-030 Kiểm tra thông tin đặt hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-030](../../specs/functions.md#L164)                                                                                     |
| Tham chiếu nghiệp vụ       | U5; 1.46                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/checkout/preview`                                                                                            |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Tham chiếu dòng giỏ hoặc biến thể mua ngay. Khi có thông tin giao nhận, gửi địa chỉ đã lưu thuộc người mua. Frontend hiện thử `cartItemIds` và `addressId`.

### Response thành công

- Đề xuất trả `checkoutId`, tổng tiền hàng, phí giao, giảm giá và tổng thanh toán theo shop và toàn checkout. Kèm các phương thức khả dụng, trong đó Ví Anhà chỉ khả dụng khi ví đang hoạt động, đã đặt mã PIN (`walletPinSet`) và số dư đủ; chưa đặt PIN thì trang thanh toán hiện link sang trang Ví để đặt PIN. Nạp tiền vào ví không cần PIN. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Dòng hàng không hợp lệ hoặc chi phí không tính được.

### Quy tắc nghiệp vụ

- Giá, tồn, phí và voucher do backend tính. Khi dữ liệu thay đổi, trả báo giá mới để người mua xác nhận lại theo R-03.

### Đối chiếu thiết kế

- Bảng chi phí gồm tiền hàng, phí giao, giảm giá và tổng theo từng nhóm gian hàng, kèm tổng toàn checkout. Xem R-03. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=89-5764)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.

### Giá sỉ và voucher

Giá sỉ áp theo số lượng của cùng một biến thể. Nếu khớp một bậc, dùng đơn giá của bậc đó; nếu không khớp, dùng giá lẻ. Voucher đủ điều kiện được tính sau, trên số tiền hàng đã áp giá sỉ. Checkout vẫn áp dụng điều kiện, mức giảm tối đa và phạm vi của từng voucher. [Hợp đồng giá sỉ theo biến thể](../seller/S018-set-wholesale-pricing.md).
