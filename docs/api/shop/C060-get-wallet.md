# C-060 Xem số dư, lịch sử giao dịch

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-060](../../specs/functions.md#L221)                                                                                     |
| Tham chiếu nghiệp vụ       | U7; 1.128                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/wallet`<br>`GET /api/v1/wallet/transactions`                                                                  |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Cursor cho lịch sử giao dịch.

### Response thành công

- Số dư và lịch sử của ví hiện tại.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Ví chưa kích hoạt hoặc cursor sai.

### Quy tắc nghiệp vụ

- Hiển thị số dư khả dụng và lịch sử của ví người mua. Bản dev ghi có tiền hoàn COD và ghi nợ khi ví đủ trả toàn bộ đơn mới. Frontend checkout nhận phương thức khả dụng từ báo giá. Ví Shop và Seller dùng chung lõi sổ giao dịch với số dư riêng.

### Đối chiếu thiết kế

- Cần số dư khả dụng, trạng thái ví, loại giao dịch, số tiền, thời điểm và mã đơn liên quan được phép xem. Xem R-09. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=323-15049)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
