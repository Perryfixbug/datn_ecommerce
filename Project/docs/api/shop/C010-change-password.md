# C-010 Đổi mật khẩu

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [C-010](../../specs/functions.md#L129) |
| Tham chiếu nghiệp vụ | U4; 1.44 |
| Actor | Người mua |
| Method/path | `POST /api/v1/me/password` |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Mật khẩu mới và bằng chứng xác thực theo luồng.

### Response thành công

- Kết quả đổi mật khẩu.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Xác thực thất bại hoặc mật khẩu sai chính sách.

### Quy tắc nghiệp vụ

- Thay mật khẩu theo bước xác thực của luồng.
- Chính sách mật khẩu và thu hồi phiên TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
