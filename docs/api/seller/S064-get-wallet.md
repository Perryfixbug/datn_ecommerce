# S-064 Xem số dư, lịch sử giao dịch

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-064](../../specs/functions.md#L347)                                                                            |
| Tham chiếu nghiệp vụ       | U7; 1.128                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/wallet`<br>`GET /api/v1/seller/wallet/transactions`                                           |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Cursor cho phần lịch sử.

### Response thành công

- API tóm tắt trả số dư khả dụng và tiền tạm giữ. API giao dịch trả lịch sử đối soát với ID, loại, số tiền và trạng thái. Đây là bề mặt chỉ đọc của bản dev. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Phiên thiếu quyền hoặc cursor sai.

### Quy tắc nghiệp vụ

- Bản dev chỉ đọc dữ liệu đối soát. Các khoản tạm giữ và biến động do bán hàng truy vết theo đơn shop và giao dịch gốc.
- Có thể dùng chung lõi sổ giao dịch cho hai vai trò. Backend kiểm tra chủ sở hữu và vai trò, với số dư độc lập theo vai trò.
- Chuyển tiền tạm giữ sang khả dụng khi đơn shop ở trạng thái đã nhận và không có tranh chấp đang mở, hoặc khi có phán quyết người bán thắng. Hai điều kiện cùng xảy ra vẫn chỉ ghi nhận một lần giải ngân cho đơn shop.
- Hoàn COD đã thu được ghi có vào Ví Anhà của người mua. Hoàn VNPay về giao dịch gốc.

### Đối chiếu thiết kế

- Hiển thị số dư khả dụng, tiền tạm giữ và trạng thái giao dịch. Liên kết ngân hàng và rút tiền thuộc giai đoạn sau. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-18250)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
