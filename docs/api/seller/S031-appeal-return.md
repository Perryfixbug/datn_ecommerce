# S-031 Kháng cáo hoàn hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-031](../../specs/functions.md#L287)                                                                            |
| Tham chiếu nghiệp vụ       | U9; 1.61                                                                                                          |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/appeal`                                             |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Lý do phản đối và tham chiếu bằng chứng.

### Response thành công

- Hồ sơ tranh chấp được gửi lên sàn.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Yêu cầu ngoài phạm vi, hết hạn hoặc đã kháng cáo.

### Quy tắc nghiệp vụ

- Chuyển hồ sơ tới Admin với ID `dispute:{orderId}:{storeId}`. Người mua thắng thì hoàn toàn bộ đơn shop. Người bán thắng thì giải ngân khoản tạm giữ cho shop đúng một lần. A-033 hiện chỉ phân xử và thông báo.

### Đối chiếu thiết kế

- Tranh chấp chuyển sang Admin A-033 theo ID `dispute:{orderId}:{storeId}`. Phán quyết được ghi và thông báo hai bên; chưa có tự chuyển tiền. Tự tạo phân xử, bổ sung bằng chứng và timeline công khai xem R-04–R-05. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-19392)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
