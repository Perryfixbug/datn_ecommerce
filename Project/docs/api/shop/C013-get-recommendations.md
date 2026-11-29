# C-013 Xem sản phẩm gợi ý

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-013](../../specs/functions.md#L137)                           |
| Tham chiếu nghiệp vụ       | YC; 1.23                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/products/recommendations`                           |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- Ngữ cảnh gợi ý và quyền dùng lịch sử TBD.

### Response thành công

- Danh sách gợi ý theo thứ tự xếp hạng.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Cách phản hồi khi thiếu dữ liệu hoặc lỗi thuật toán TBD.

### Quy tắc nghiệp vụ

- Gợi ý theo lịch sử xem/tìm kiếm/mua; dự phòng bằng điểm tương thích thuộc tính tĩnh nếu thuật toán đồ thị gặp sự cố.
- Tiêu chí xếp hạng, quyền dùng dữ liệu hành vi và phương án dự phòng cần chốt.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
