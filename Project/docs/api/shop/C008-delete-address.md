# C-008 Xóa địa chỉ

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [C-008](../../specs/functions.md#L127) |
| Tham chiếu nghiệp vụ | U4; 1.42 |
| Actor | Người mua |
| Method/path | `DELETE /api/v1/me/addresses/{addressId}` |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- addressId.

### Response thành công

- Kết quả xóa khỏi sổ địa chỉ.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Địa chỉ không tồn tại hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Xóa địa chỉ khỏi sổ địa chỉ cá nhân.
- Giữ snapshot đơn cũ; xử lý khi xóa địa chỉ mặc định TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
