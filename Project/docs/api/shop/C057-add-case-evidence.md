# C-057 Bổ sung thông tin yêu cầu

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-057](../../specs/functions.md#L211)                                                                                     |
| Tham chiếu nghiệp vụ       | U22; 1.125                                                                                                                 |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/support/requests/{requestId}/evidence`                                                                       |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- requestId, nội dung bổ sung và tham chiếu bằng chứng.

### Response thành công

- Nội dung bổ sung đã tiếp nhận.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Hồ sơ đã đóng hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Bổ sung nội dung/bằng chứng khi yêu cầu chờ xử lý; chặn nếu đã đóng.
- Chốt định danh dùng chung giữa các loại hồ sơ và cập nhật đồng thời với thao tác đóng.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
