# S-044 Xem lịch sử, kết quả yêu cầu

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-044](../../specs/functions.md#L310)                                                                            |
| Tham chiếu nghiệp vụ       | U22; 1.126                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/cases`<br>`GET /api/v1/seller/cases/{caseId}`                                                 |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Cursor hoặc caseId.

### Response thành công

- Danh sách và chi tiết hồ sơ, trạng thái, kết quả.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Hồ sơ ngoài phạm vi hoặc cursor sai.

### Quy tắc nghiệp vụ

- Xem danh sách, trạng thái, nội dung và kết quả xử lý.
- Chốt dữ liệu kết luận và ghi chú được phép trả cho người bán.

### Đối chiếu thiết kế

- Đề xuất cùng namespace ID hồ sơ của Admin. Đánh giá riêng phạm vi tranh chấp hoàn hàng và quyền xem dữ liệu, xem R-05. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-19392)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
