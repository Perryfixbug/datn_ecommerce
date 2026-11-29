# C-053 Đánh dấu tất cả đã đọc

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-053](../../specs/functions.md#L202)                                                                                     |
| Tham chiếu nghiệp vụ       | U10; 1.64                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/notifications/read-all`                                                                                      |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Tài khoản lấy từ phiên; mốc cập nhật TBD.

### Response thành công

- Đề xuất trả `updatedCount` là số mục vừa chuyển sang đã đọc của người gọi. Gọi lại khi không còn mục mới trả 0. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Phiên không hợp lệ.

### Quy tắc nghiệp vụ

- Cập nhật trạng thái toàn bộ thông báo của tài khoản.
- Chốt cách xử lý thông báo mới đến đồng thời.

### Đối chiếu thiết kế

- Đề xuất trả `updatedCount` và hỗ trợ gọi lặp theo Admin A-044. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=114-6384)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
