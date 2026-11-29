# C-014 Xem gợi ý từ khóa

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-014](../../specs/functions.md#L138)                           |
| Tham chiếu nghiệp vụ       | U1; 1.24                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/search/suggestions`                                 |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- Query từ khóa đang nhập.

### Response thành công

- Danh sách từ khóa gợi ý.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Query không hợp lệ.

### Quy tắc nghiệp vụ

- Hiển thị từ khóa gợi ý khi nhập tìm kiếm.
- Nguồn gợi ý, độ dài tối thiểu và giới hạn kết quả TBD.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
