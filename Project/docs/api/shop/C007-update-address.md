# C-007 Sửa địa chỉ

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [C-007](../../specs/functions.md#L126) |
| Tham chiếu nghiệp vụ | U4; 1.41 |
| Actor | Người mua |
| Method/path | `GET /api/v1/me/addresses`<br>`PATCH /api/v1/me/addresses/{addressId}` |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- GET lấy sổ địa chỉ theo phiên. PATCH nhận `addressId` và các trường cần cập nhật.

### Response thành công

- GET trả danh sách địa chỉ gồm ID, tên người nhận và địa chỉ hiển thị để dùng ở checkout. PATCH trả địa chỉ sau cập nhật.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Địa chỉ không tồn tại hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Cập nhật địa chỉ đã lưu thuộc tài khoản hiện tại.

### Đối chiếu thiết kế

- Sổ địa chỉ đọc danh sách qua `GET /api/v1/me/addresses` trước khi sửa, xóa hoặc chọn mặc định. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=122-6817)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
