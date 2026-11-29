# C-006 Thêm địa chỉ

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [C-006](../../specs/functions.md#L125) |
| Tham chiếu nghiệp vụ | U4; 1.40 |
| Actor | Người mua |
| Method/path | `POST /api/v1/me/addresses` |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Thông tin người nhận và địa chỉ giao hàng.

### Response thành công

- Địa chỉ đã lưu.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Thông tin địa chỉ không hợp lệ.

### Quy tắc nghiệp vụ

- Lưu địa chỉ nhận hàng mới cho tài khoản.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
